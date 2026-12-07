import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Sprout, ArrowRight, UserPlus, LogIn } from 'lucide-react';
import { useFarmMind } from '../../context/FarmMindContext';

const AuthPage = ({ mode = 'login' }) => {
  const navigate = useNavigate();
  const { registerUser, loginUser } = useFarmMind();

  const [form, setForm] = useState({
    fullName: '',
    username: '',
    age: '',
    mobile: '',
    village: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');

  const isRegister = mode === 'register';

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (isRegister) {
      if (!form.fullName || !form.username || !form.mobile || !form.password) {
        setError('Please fill all required fields.');
        return;
      }
      if (form.password !== form.confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      const res = registerUser(form);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      navigate('/login');
    } else {
      if (!form.username || !form.password) {
        setError('Enter your username and password.');
        return;
      }
      const res = loginUser(form.username, form.password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      navigate('/dashboard');
    }
  };

  return (
    <div className="min-h-screen bg-light-surface flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-light-outline-variant/70 rounded-3xl p-6 md:p-8 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-light-primary text-white flex items-center justify-center">
            <Sprout size={22} />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-light-on-surface">
              {isRegister ? 'Create Farmer Account' : 'Farmer Login'}
            </h1>
            <p className="text-xs text-light-on-surface-variant">
              {isRegister ? 'Register once, works offline on your device' : 'Demo account: username "ramesh", password "123"'}
            </p>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold px-3.5 py-2.5 rounded-xl">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {isRegister && (
            <>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="e.g., Ramesh Patil"
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-light-primary"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Age</label>
                  <input
                    type="number"
                    min="18"
                    max="99"
                    value={form.age}
                    onChange={(e) => setForm({ ...form, age: e.target.value })}
                    placeholder="42"
                    className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-light-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    required
                    value={form.mobile}
                    onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                    placeholder="9822011223"
                    className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-light-primary"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Village / District</label>
                <input
                  type="text"
                  value={form.village}
                  onChange={(e) => setForm({ ...form, village: e.target.value })}
                  placeholder="Baramati, Pune"
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-light-primary"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Username</label>
            <input
              type="text"
              required
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              placeholder="ramesh"
              className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-light-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="••••••"
              className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-light-primary"
            />
          </div>

          {isRegister && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Confirm Password</label>
              <input
                type="password"
                required
                value={form.confirmPassword}
                onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                placeholder="••••••"
                className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-light-primary"
              />
            </div>
          )}

          <button
            type="submit"
            className="w-full bg-light-primary hover:bg-light-primary-container text-white font-semibold py-3 rounded-xl flex items-center justify-center gap-2 transition-colors"
          >
            {isRegister ? <UserPlus size={18} /> : <LogIn size={18} />}
            <span>{isRegister ? 'Register Account' : 'Login to FarmMind'}</span>
            <ArrowRight size={16} />
          </button>
        </form>

        <div className="text-center text-xs text-gray-600 pt-2 border-t border-gray-100">
          {isRegister ? (
            <>
              Already registered?{' '}
              <Link to="/login" className="font-bold text-light-primary hover:underline">
                Login here
              </Link>
            </>
          ) : (
            <>
              New farmer?{' '}
              <Link to="/register" className="font-bold text-light-primary hover:underline">
                Create an account
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
