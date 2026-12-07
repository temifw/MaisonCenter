-- =====================================================================
-- 008_booking_changes.sql
-- Lets bookings be CHANGED after they're made, by staff (anything) and
-- by guests (their own booking, identified by booking code + email, the
-- same pair the public lookup uses). Also lets guests cancel.
--
-- All room re-assignment happens here, in one transaction, with the
-- same locking approach as create_booking (004). The no_double_booking
-- exclusion constraint (003) stays the final guarantee.
--
-- Guest rules (enforced here, not just in the API):
--   * only 'pending' / 'confirmed' bookings
--   * only while check-in is still in the future (until the end of the
--     day before arrival, in the database's timezone — UTC on Supabase)
--   * new dates must start after today too
--   * guests may change dates, guest count, phone and special requests;
--     not the room type, the room, their name or their email
--
-- Staff may change pending, confirmed and checked-in bookings.
--
-- Run AFTER 001–007. Safe to re-run.
-- =====================================================================

-- ----- 1. Internal: apply a change to one booking --------------------
-- Not callable by API roles (see the revoke at the bottom). The public
-- wrappers below do the permission checks, then call this.
--
-- Room choice:
--   p_room_id given          -> that exact room (staff only)
--   current room still fits  -> keep it (same type, free for new dates)
--   otherwise                -> first free room of the target type
-- Price is recomputed (base_price x nights) only when the dates or the
-- room type change, so editing a note never re-prices a booking.
create or replace function public._apply_booking_change(
  p_booking_id       uuid,
  p_check_in         date,
  p_check_out        date,
  p_guests_count     int,
  p_special_requests text,
  p_room_type_id     uuid default null,
  p_room_id          uuid default null,
  p_by_staff         boolean default false
)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking   public.bookings%rowtype;
  v_old_type  uuid;
  v_type      uuid;
  v_capacity  int;
  v_room_id   uuid;
  v_price     numeric(10,2);
  v_range     daterange;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  -- Staff may also adjust a stay in progress (e.g. extend it).
  if v_booking.status not in ('pending', 'confirmed')
     and not (p_by_staff and v_booking.status = 'checked_in') then
    raise exception 'Only upcoming bookings can be changed (this one is %)',
      replace(v_booking.status::text, '_', ' ') using errcode = '22023';
  end if;
  if p_check_out <= p_check_in then
    raise exception 'Check-out must be after check-in' using errcode = '22023';
  end if;
  if p_guests_count is null or p_guests_count < 1 then
    raise exception 'Number of guests must be at least 1' using errcode = '22023';
  end if;

  select room_type_id into v_old_type from public.rooms where id = v_booking.room_id;

  -- A specific room implies its type.
  if p_room_id is not null then
    select room_type_id into v_type from public.rooms where id = p_room_id;
    if v_type is null then
      raise exception 'Room not found' using errcode = 'P0002';
    end if;
  else
    v_type := coalesce(p_room_type_id, v_old_type);
  end if;

  select capacity into v_capacity
  from public.room_types where id = v_type and is_active = true;
  if v_capacity is null then
    raise exception 'That room type is not available' using errcode = '22023';
  end if;
  if p_guests_count > v_capacity then
    raise exception 'This room sleeps at most % guest%', v_capacity,
      case when v_capacity = 1 then '' else 's' end using errcode = '22023';
  end if;

  v_range := daterange(p_check_in, p_check_out, '[)');

  if p_room_id is not null then
    select r.id into v_room_id
    from public.rooms r
    where r.id = p_room_id and r.is_active = true and r.status <> 'maintenance'
    for update;
    if v_room_id is null then
      raise exception 'That room is not available for booking' using errcode = 'P0002';
    end if;
    if exists (
      select 1 from public.bookings b
      where b.room_id = v_room_id and b.id <> p_booking_id
        and b.status in ('pending','confirmed','checked_in')
        and b.stay && v_range
    ) then
      raise exception 'That room is already booked for those dates' using errcode = '23P01';
    end if;
  else
    -- Prefer the current room if it is the right type and still free.
    select r.id into v_room_id
    from public.rooms r
    where r.id = v_booking.room_id
      and r.room_type_id = v_type
      and r.is_active = true and r.status <> 'maintenance'
      and not exists (
        select 1 from public.bookings b
        where b.room_id = r.id and b.id <> p_booking_id
          and b.status in ('pending','confirmed','checked_in')
          and b.stay && v_range
      )
    for update;

    if v_room_id is null then
      select r.id into v_room_id
      from public.rooms r
      where r.room_type_id = v_type
        and r.is_active = true and r.status <> 'maintenance'
        and not exists (
          select 1 from public.bookings b
          where b.room_id = r.id and b.id <> p_booking_id
            and b.status in ('pending','confirmed','checked_in')
            and b.stay && v_range
        )
      order by r.room_number
      limit 1
      for update of r skip locked;
    end if;

    if v_room_id is null then
      raise exception 'No rooms of that type are available for those dates' using errcode = 'P0001';
    end if;
  end if;

  if p_check_in <> v_booking.check_in
     or p_check_out <> v_booking.check_out
     or v_type <> v_old_type then
    select base_price * (p_check_out - p_check_in) into v_price
    from public.room_types where id = v_type;
  else
    v_price := v_booking.total_price;
  end if;

  begin
    update public.bookings
    set room_id          = v_room_id,
        check_in         = p_check_in,
        check_out        = p_check_out,
        guests_count     = p_guests_count,
        special_requests = nullif(trim(coalesce(p_special_requests, '')), ''),
        total_price      = v_price,
        updated_at       = now()
    where id = p_booking_id
    returning * into v_booking;
  exception when exclusion_violation then
    raise exception 'That room was just booked by someone else. Please try again.'
      using errcode = '23P01';
  end;

  return v_booking;
end;
$$;

-- ----- 2. Shared: the guest-facing view of a booking -----------------
-- What get_booking_by_code returns, plus what the "change booking" form
-- needs: phone, capacity, nightly rate and whether changes are allowed.
create or replace function public._guest_booking_json(p_booking_id uuid)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
           'booking_code',     b.booking_code,
           'status',           b.status,
           'check_in',         b.check_in,
           'check_out',        b.check_out,
           'guests_count',     b.guests_count,
           'total_price',      b.total_price,
           'special_requests', b.special_requests,
           'created_at',       b.created_at,
           'updated_at',       b.updated_at,
           'guest_name',       g.full_name,
           'guest_phone',      g.phone,
           'room_number',      r.room_number,
           'room_type',        rt.name,
           'capacity',         rt.capacity,
           'nightly_rate',     rt.base_price,
           'can_manage',       b.status in ('pending','confirmed') and b.check_in > current_date
         )
  from public.bookings b
  join public.guests     g  on g.id  = b.guest_id
  join public.rooms      r  on r.id  = b.room_id
  join public.room_types rt on rt.id = r.room_type_id
  where b.id = p_booking_id;
$$;

-- Resolve code + email to a booking id, or NULL when they don't match.
create or replace function public._booking_id_by_code(p_code text, p_email text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select b.id
  from public.bookings b
  join public.guests g on g.id = b.guest_id
  where p_code is not null and p_email is not null
    and upper(b.booking_code) = upper(trim(p_code))
    and lower(g.email)        = lower(trim(p_email))
  limit 1;
$$;

-- ----- 3. Public lookup, now with the extra fields --------------------
create or replace function public.get_booking_by_code(p_code text, p_email text)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  v_id := public._booking_id_by_code(p_code, p_email);
  if v_id is null then return null; end if;
  return public._guest_booking_json(v_id);
end;
$$;

-- ----- 4. Guest: change own booking -----------------------------------
-- Returns the updated guest view, or NULL if code + email don't match
-- (same "not found" answer as the lookup, so codes can't be probed).
create or replace function public.guest_update_booking(
  p_code             text,
  p_email            text,
  p_check_in         date,
  p_check_out        date,
  p_guests_count     int,
  p_special_requests text default null,
  p_guest_phone      text default null
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id     uuid;
  v_status booking_status;
  v_in     date;
  v_guest  uuid;
begin
  v_id := public._booking_id_by_code(p_code, p_email);
  if v_id is null then return null; end if;

  select status, check_in, guest_id into v_status, v_in, v_guest
  from public.bookings where id = v_id;
  if v_status not in ('pending', 'confirmed') or v_in <= current_date then
    raise exception 'This booking can no longer be changed online. Please contact the hotel.'
      using errcode = '42501';
  end if;
  if p_check_in <= current_date then
    raise exception 'The new check-in date must be after today' using errcode = '22023';
  end if;

  perform public._apply_booking_change(v_id, p_check_in, p_check_out, p_guests_count, p_special_requests);

  update public.guests
  set phone = nullif(trim(coalesce(p_guest_phone, '')), '')
  where id = v_guest;

  return public._guest_booking_json(v_id);
end;
$$;

-- ----- 5. Guest: cancel own booking -----------------------------------
create or replace function public.guest_cancel_booking(p_code text, p_email text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id     uuid;
  v_status booking_status;
  v_in     date;
begin
  v_id := public._booking_id_by_code(p_code, p_email);
  if v_id is null then return null; end if;

  select status, check_in into v_status, v_in
  from public.bookings where id = v_id for update;
  if v_status = 'cancelled' then
    raise exception 'This booking is already cancelled' using errcode = '22023';
  end if;
  if v_status not in ('pending', 'confirmed') or v_in <= current_date then
    raise exception 'This booking can no longer be cancelled online. Please contact the hotel.'
      using errcode = '42501';
  end if;

  update public.bookings
  set status = 'cancelled', updated_at = now()
  where id = v_id;

  return public._guest_booking_json(v_id);
end;
$$;

-- ----- 6. Staff: change any upcoming or in-progress booking ----------
-- Guest name / email / phone update the guest's directory entry, which
-- is shared by all of that guest's bookings. Pass null to leave a field
-- unchanged (an empty string clears email / phone).
create or replace function public.staff_update_booking(
  p_booking_id       uuid,
  p_check_in         date,
  p_check_out        date,
  p_guests_count     int,
  p_special_requests text default null,
  p_room_type_id     uuid default null,
  p_room_id          uuid default null,
  p_guest_name       text default null,
  p_guest_email      text default null,
  p_guest_phone      text default null
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings%rowtype;
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Staff access required' using errcode = '42501';
  end if;

  v_booking := public._apply_booking_change(
    p_booking_id, p_check_in, p_check_out, p_guests_count,
    p_special_requests, p_room_type_id, p_room_id, true
  );

  update public.guests
  set full_name = coalesce(nullif(trim(p_guest_name), ''), full_name),
      email     = case when p_guest_email is null then email
                       else nullif(trim(p_guest_email), '') end,
      phone     = case when p_guest_phone is null then phone
                       else nullif(trim(p_guest_phone), '') end
  where id = v_booking.guest_id;

  return row_to_json(v_booking);
end;
$$;

-- ----- 7. Permissions --------------------------------------------------
-- Internal helpers: not callable through the API.
revoke execute on function public._apply_booking_change(uuid, date, date, int, text, uuid, uuid, boolean) from public, anon, authenticated;
revoke execute on function public._guest_booking_json(uuid) from public, anon, authenticated;
revoke execute on function public._booking_id_by_code(text, text) from public, anon, authenticated;

grant execute on function public.get_booking_by_code(text, text) to anon, authenticated;
grant execute on function public.guest_update_booking(text, text, date, date, int, text, text) to anon, authenticated;
grant execute on function public.guest_cancel_booking(text, text) to anon, authenticated;
grant execute on function public.staff_update_booking(uuid, date, date, int, text, uuid, uuid, text, text, text) to authenticated;

-- =====================================================================
-- Verification (run in the SQL editor after applying):
--   select public.get_booking_by_code('MC-XXXXXXXX', 'guest@example.com');
--   -- should include capacity, nightly_rate and can_manage
-- =====================================================================
