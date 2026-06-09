import React, { useState } from 'react';
import ChatScreen from './ChatScreen';
import { auth } from './firebase';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { getDatabase, ref, set } from "firebase/database";

function App() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [user, setUser] = useState(null);

  const db = getDatabase(); // Database initialize kiya

  const handleSignUp = async (e) => {
    e.preventDefault();
    if (!email || !password) return alert("Please fill all fields");
    try {
      const result = await createUserWithEmailAndPassword(auth, email, password);
      const newUser = result.user;

      // Admin logic
      const isAdmin = (email === "priyasingh81309@gmail.com");

      // Firebase database mein user ka profile save kar rahe hain
      await set(ref(db, 'users/' + newUser.uid), {
        email: email,
        name: email.split('@')[0], 
        role: isAdmin ? "admin" : "user",
        status: "Available"
      });

      setUser(newUser);
      alert("Account created successfully! 🎉");
    } catch (error) {
      alert("Error: " + error.message);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) return alert("Please fill all fields");
    try {
      const result = await signInWithEmailAndPassword(auth, email, password);
      setUser(result.user);
      alert("Logged in successfully! 👋");
    } catch (error) {
      alert("Error: " + error.message);
    }
  };

  const handleLogout = () => {
    signOut(auth).then(() => setUser(null));
  };

  return (
    <div style={styles.container}>
      {!user ? (
        <div style={styles.card}>
          <h2 style={styles.title}>Quick Chat 💬</h2>
          <form onSubmit={isSignUp ? handleSignUp : handleLogin} style={styles.form}>
            <h3 style={{ textAlign: 'center', margin: '0 0 10px 0', color: '#555' }}>
              {isSignUp ? "Create Account" : "Login"}
            </h3>
            
            <label>Email Address:</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} style={styles.input} />
            
            <label>Password:</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} style={styles.input} />
            
            <button type="submit" style={isSignUp ? styles.buttonSuccess : styles.button}>
              {isSignUp ? "Sign Up" : "Login"}
            </button>

            <p style={{ textAlign: 'center', marginTop: '15px', fontSize: '14px' }}>
              <span onClick={() => setIsSignUp(!isSignUp)} style={{ color: '#4F46E5', cursor: 'pointer', fontWeight: 'bold', textDecoration: 'underline' }}>
                {isSignUp ? "Already have an account? Login here" : "New to Quick Chat? Create account"}
              </span>
            </p>
          </form>
        </div>
      ) : (
        <ChatScreen handleLogout={handleLogout} />
      )}
    </div>
  );
}

const styles = {
  container: { background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', fontFamily: 'sans-serif' },
  card: { background: 'rgba(255, 255, 255, 0.95)', padding: '30px', borderRadius: '12px', boxShadow: '0 8px 32px 0 rgba(0, 0, 0, 0.2)', width: '350px' },
  title: { textAlign: 'center', color: '#333', marginBottom: '10px' },
  form: { display: 'flex', flexDirection: 'column', gap: '8px' },
  input: { padding: '10px', borderRadius: '6px', border: '1px solid #ccc', fontSize: '15px', marginBottom: '8px' },
  button: { padding: '10px', background: '#4F46E5', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '16px', fontWeight: 'bold' },
  buttonSuccess: { padding: '10px', background: '#10B981', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '16px', fontWeight: 'bold' }
};

export default App;