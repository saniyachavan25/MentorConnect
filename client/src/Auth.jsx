import { useState } from "react";
import { supabase } from "./supabase";

export default function Auth({ onLogin }) {
  const [isSignup, setIsSignup] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("student");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: name, role },
          },
        });
        if (error) throw error;

        if (data.session) {
          onLogin(data.session.user);
        } else {
          setError("Signup successful! Please verify your email, then log in.");
          setIsSignup(false);
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        onLogin(data.user);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth">
      <aside className="auth-side">
        <h1>Learn together. Build together.</h1>
        <p>
          Meet your mentor on video, write code in one shared editor and chat
          as you go.
        </p>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <h2>{isSignup ? "Create your account" : "Welcome back"}</h2>

          <form onSubmit={handleSubmit}>
            {isSignup && (
              <>
                <label>
                  Full name
                  <input
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </label>
                <label>
                  I am a
                  <select value={role} onChange={(e) => setRole(e.target.value)}>
                    <option value="student">Student</option>
                    <option value="mentor">Mentor</option>
                  </select>
                </label>
              </>
            )}

            <label>
              Email address
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                autoComplete={isSignup ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
              />
            </label>

            {error && (
              <p
                role="alert"
                className={
                  error.startsWith("Signup successful")
                    ? "error-message notice"
                    : "error-message"
                }
              >
                {error}
              </p>
            )}

            <button type="submit" className="primary-button" disabled={loading}>
              {loading ? "Please wait..." : isSignup ? "Sign up" : "Log in"}
            </button>
          </form>

          <p className="auth-switch">
            {isSignup ? "Already have an account?" : "New to MentorConnect?"}{" "}
            <button
              type="button"
              onClick={() => {
                setIsSignup(!isSignup);
                setError("");
              }}
            >
              {isSignup ? "Log in" : "Sign up"}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}