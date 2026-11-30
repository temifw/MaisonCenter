import { useEffect, useState } from 'react';
import Layout from '../components/Layout';
import { hotelService, type RoomType } from '../services/hotelService';

const Rooms = () => {
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    hotelService.getRoomTypes()
      .then((res) => setRoomTypes(res.data))
      .catch(() => setRoomTypes([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <Layout>
      <div className="font-body-md text-on-surface">
      {/* Page Header */}
      <header className="pt-32 md:pt-48 pb-16 md:pb-24 px-6 md:px-12 w-full text-center">
        <span className="font-label-caps text-[#776E20] mb-4 block">EXCEPTIONAL LIVING</span>
        <h1 className="font-display-lg text-4xl md:text-display-lg text-stone-900 mb-6">Our Accommodations</h1>
        <p className="max-w-2xl mx-auto text-stone-500 font-body-lg">A curated collection of sanctuaries designed for the discerning traveler. Each space is a masterclass in architectural serenity and bespoke comfort.</p>
      </header>
      {/* Live Rooms From The Database */}
      <main className="px-6 md:px-12 pb-16 md:pb-32 w-full">
        {loading && <p className="text-center text-stone-500 mb-16">Loading accommodations…</p>}
        {!loading && roomTypes.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-gutter gap-y-16 mb-24">
            {roomTypes.map((rt) => (
              <div className="group flex flex-col" key={rt.id}>
                <div className="aspect-[4/5] overflow-hidden bg-stone-100 mb-8 border border-stone-200/20 flex items-center justify-center">
                  <span className="material-symbols-outlined text-7xl text-stone-300">king_bed</span>
                </div>
                <div className="flex justify-between items-start mb-4">
                  <h2 className="font-headline-md text-stone-900">{rt.name}</h2>
                  <div className="text-right">
                    <span className="font-label-caps text-stone-400 block mb-1">FROM</span>
                    <span className="font-headline-md text-stone-900">${rt.base_price}</span>
                  </div>
                </div>
                {rt.description && <p className="text-stone-500 font-body-md mb-4">{rt.description}</p>}
                <div className="flex gap-3 mb-6 flex-wrap">
                  <span className="px-3 py-1 border border-stone-200 font-label-caps text-[10px] text-stone-500">SLEEPS {rt.capacity}</span>
                  {(rt.amenities ?? []).slice(0, 2).map((a) => (
                    <span key={a} className="px-3 py-1 border border-stone-200 font-label-caps text-[10px] text-stone-500 uppercase">{a}</span>
                  ))}
                </div>
                <a href={`/book?type=${rt.id}`} className="mt-auto block text-center w-full py-4 border border-stone-900 font-label-caps tracking-widest text-stone-900 hover:bg-stone-900 hover:text-white transition-colors duration-300 uppercase">
                  Reserve
                </a>
              </div>
            ))}
          </div>
        )}
        {!loading && roomTypes.length === 0 && (
          <p className="text-center text-stone-500 mb-16">Our accommodations are being prepared. Please check back soon.</p>
        )}

      </main>
      {/* Compare Section (Bento Style) */}
      <section className="bg-stone-50 py-16 md:py-32 px-6 md:px-12 border-t border-stone-200">
        <div className="w-full">
          <div className="mb-16">
            <span className="font-label-caps text-[#776E20] mb-4 block">AT A GLANCE</span>
            <h2 className="font-headline-lg text-stone-900">Compare Amenities</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2 bg-white p-12 border border-stone-200/60">
              <span className="material-symbols-outlined text-4xl text-[#776E20] mb-6">concierge</span>
              <h3 className="font-headline-md mb-4">Concierge Excellence</h3>
              <p className="text-stone-500 font-body-md">24/7 dedicated service for all suite tiers, including private travel arrangements and dining reservations.</p>
            </div>
            <div className="bg-white p-12 border border-stone-200/60">
              <span className="material-symbols-outlined text-4xl text-[#776E20] mb-6">wifi</span>
              <h3 className="font-label-caps text-stone-900 mb-4">FIBER WEB</h3>
              <p className="text-stone-500 text-xs uppercase tracking-widest">Global standard connectivity across the entire center.</p>
            </div>
            <div className="bg-white p-12 border border-stone-200/60">
              <span className="material-symbols-outlined text-4xl text-[#776E20] mb-6">local_bar</span>
              <h3 className="font-label-caps text-stone-900 mb-4">MINI BAR</h3>
              <p className="text-stone-500 text-xs uppercase tracking-widest">Curated local spirits and artisan snacks included.</p>
            </div>
          </div>
        </div>
      </section>
    </div>
    </Layout>
  );
};

export default Rooms;
