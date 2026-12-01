import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/useAuth';
import './SignIn.css';

const SignIn = () => {
    const { login } = useAuth();

    // Reaching the sign-in screen ends any existing session, so the
    // "Sign Out" links throughout the app (which point here) just work.
    useEffect(() => {
        localStorage.removeItem('authToken');
    }, []);

    const [showPassword, setShowPassword] = useState(false);
    const [isAuthenticating, setIsAuthenticating] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setIsAuthenticating(true);
        try {
            const user = await login(email, password);
            if (!user.isStaff) {
                setError('This account is not authorized for staff access.');
                localStorage.removeItem('authToken');
                return;
            }
            window.location.href = '/admin/dashboard';
        } catch (err) {
            const res = axios.isAxiosError(err) ? err.response : undefined;
            const apiMsg = (res?.data as { error?: string } | undefined)?.error;
            if (apiMsg) {
                // Server responded with a real error (e.g. wrong password).
                setError(apiMsg);
            } else if (res) {
                setError(`Server error (${res.status}). Check the API logs.`);
            } else {
                // No response at all => the API wasn't reachable.
                setError('Cannot reach the server. Locally, is `npm run dev` running?');
            }
        } finally {
            setIsAuthenticating(false);
        }
    };

    return (
        <main className="signin-page">
            <div className="signin-shell">
                <section className="signin-main" aria-labelledby="signin-title">
                    <a className="signin-brand" href="/" aria-label="Maison Center home">
                        <span className="signin-brand-mark" aria-hidden="true">
                            <span className="material-symbols-outlined">domain</span>
                        </span>
                        <span className="signin-brand-name">Maison Center</span>
                    </a>

                    <div className="signin-content">
                        <header className="signin-heading">
                            <h1 id="signin-title">Log in to your account</h1>
                            <p>Please enter your details</p>
                        </header>

                        {error && (
                            <div className="signin-error" role="alert">
                                <span className="material-symbols-outlined" aria-hidden="true">error</span>
                                <span>{error}</span>
                            </div>
                        )}

                        <form className="signin-form" onSubmit={handleSubmit}>
                            <div className="signin-field">
                                <label htmlFor="email">Email</label>
                                <div className="signin-input-wrap">
                                    <span className="material-symbols-outlined signin-input-icon" aria-hidden="true">mail</span>
                                    <input
                                        autoComplete="username"
                                        id="email"
                                        name="email"
                                        placeholder="Enter your email"
                                        required
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="signin-field">
                                <label htmlFor="password">Password</label>
                                <div className="signin-input-wrap">
                                    <span className="material-symbols-outlined signin-input-icon" aria-hidden="true">lock</span>
                                    <input
                                        autoComplete="current-password"
                                        id="password"
                                        name="password"
                                        placeholder="Enter your password"
                                        required
                                        type={showPassword ? 'text' : 'password'}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                    />
                                    <button
                                        className="signin-password-toggle"
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                        onClick={() => setShowPassword(!showPassword)}
                                        type="button"
                                    >
                                        <span className="material-symbols-outlined" aria-hidden="true">
                                            {showPassword ? 'visibility_off' : 'visibility'}
                                        </span>
                                    </button>
                                </div>
                            </div>

                            <div className="signin-options">
                                <label className="signin-remember" htmlFor="remember">
                                    <input id="remember" name="remember" type="checkbox" />
                                    <span>Remember for 30 days</span>
                                </label>
                                <a href="#">Forgot password?</a>
                            </div>

                            <button className="signin-submit" type="submit" disabled={isAuthenticating}>
                                {isAuthenticating ? 'Signing in…' : 'Log in'}
                            </button>
                        </form>
                    </div>

                    <footer className="signin-legal">
                        By signing in, you agree to our <a href="#">Terms of Use</a>.
                    </footer>
                </section>

                <aside className="signin-visual" aria-label="Image area reserved for a future sign-in illustration" />
            </div>
        </main>
    );
};

export default SignIn;
