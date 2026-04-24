'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('يرجى تعبئة البريد الإلكتروني وكلمة المرور');
      return;
    }
    
    setError('');
    setIsLoading(true);

    // 1. جلب الـ IP الخاص بالمستخدم
    let userIp = 'Unknown';
    try {
      const ipRes = await fetch('https://api.ipify.org?format=json');
      const ipData = await ipRes.json();
      userIp = ipData.ip;
    } catch (e) {
      console.error('Could not fetch IP', e);
    }
    const userAgent = navigator.userAgent;

    // 2. التحقق مما إذا كان هذا الـ IP محظوراً مسبقاً (قبل حتى أن يحاول تسجيل الدخول)
    const { data: alertCheck } = await supabase
      .from('security_alerts')
      .select('*')
      .eq('ip_address', userIp)
      .maybeSingle(); // نستخدم maybeSingle عشان ميعملش خطأ لو الجدول فاضي

    // الحد الأقصى للمحاولات هو 3
    if (alertCheck && alertCheck.attempt_count >= 3) {
      setError('تم حظر الـ IP الخاص بك بسبب محاولات الدخول المتكررة.');
      setIsLoading(false);
      return; // نوقف الكود هنا وميستهلكش ريكويست للداتابيز
    }

    // 3. محاولة تسجيل الدخول
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) throw authError;

      // 4. في حالة النجاح
      if (data.session) {
        // نمسح التنبيه الأمني بتاع الـ IP ده لو كان موجود (عشان نسامحه لأنه دخل صح)
        if (alertCheck) {
          await supabase.from('security_alerts').delete().eq('ip_address', userIp);
        }

        // نسجل الدخول الناجح
        await supabase.from('access_logs').insert({
          event_type: 'admin_login_success',
          ip_address: userIp,
          device_info: userAgent
        });

        router.push('/secure-lecturer-portal-77x');
      }
    } catch (err: any) {
      // 5. في حالة الفشل (الباسورد غلط)
      const newCount = (alertCheck?.attempt_count || 0) + 1;

      if (alertCheck) {
        // تحديث عدد المحاولات
        await supabase.from('security_alerts').update({
          attempt_count: newCount,
          last_attempt_at: new Date().toISOString()
        }).eq('ip_address', userIp);
      } else {
        // لو مش موجود، ضيفه كأول محاولة
        const { error: insertErr } = await supabase.from('security_alerts').insert({
          ip_address: userIp, 
          attempt_count: 1,
          last_attempt_at: new Date().toISOString()
        });
        if (insertErr) console.error("Insert Alert Error:", insertErr); // عشان لو في خطأ تاني يفضح نفسه
      }

      // إظهار رسالة الخطأ المناسبة
      if (newCount >= 3) {
        setError('تم حظر الـ IP الخاص بك بسبب محاولات الدخول المتكررة.');
      } else {
        setError(`بيانات الدخول غير صحيحة. لديك ${3 - newCount} محاولات متبقية.`);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div 
      className="min-h-screen flex items-center justify-center p-6" 
      dir="rtl" 
      style={{
        background: 'radial-gradient(circle at top left, rgba(37, 99, 235, 0.1), transparent 40%), radial-gradient(circle at bottom right, rgba(37, 99, 235, 0.1), transparent 40%)',
        backgroundColor: '#f0f4fa',
        fontFamily: 'Almarai, sans-serif'
      }}
    >
      {/* Login Container */}
      <main className="w-full max-w-[450px] flex flex-col gap-8 items-center mx-auto">
        
        {/* Brand Header */}
        <div className="text-center">
          <h1 className="text-blue-600 text-4xl font-bold tracking-tighter mb-2">EduSecure</h1>
          <p className="text-slate-600 text-base">بوابة دخول المسؤولين الآمنة</p>
        </div>

        {/* Glass Login Card */}
        <div 
          className="w-full rounded-2xl p-8 sm:p-10"
          style={{
            background: 'rgba(255, 255, 255, 0.85)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 255, 255, 1)',
            boxShadow: '0 20px 40px rgba(37, 99, 235, 0.1)'
          }}
        >
          <form className="flex flex-col gap-6" onSubmit={handleLogin}>
            {error && (
              <div className="text-center bg-red-50 text-red-600 font-bold px-4 py-2 rounded-lg border border-red-100">
                {error}
              </div>
            )}

            {/* Email Field */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-bold text-slate-800" htmlFor="email">البريد الإلكتروني</label>
              <div className="relative flex items-center">
                <span className="absolute right-4 text-slate-400 material-symbols-outlined select-none pointer-events-none">mail</span>
                <input 
                  id="email" 
                  name="email" 
                  type="email"
                  placeholder="admin@edusecure.com" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-300 py-3.5 pr-12 pl-4 text-slate-900 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 outline-none transition-all"
                  style={{ textAlign: 'right', background: 'rgba(255, 255, 255, 0.9)', boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)' }}
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-bold text-slate-800" htmlFor="password">كلمة المرور</label>
              <div className="relative flex items-center">
                <span className="absolute right-4 text-slate-400 material-symbols-outlined select-none pointer-events-none">lock</span>
                <input 
                  id="password" 
                  name="password" 
                  type="password"
                  placeholder="••••••••" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-300 py-3.5 pr-12 pl-4 text-slate-900 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 outline-none transition-all tracking-widest"
                  style={{ textAlign: 'right', background: 'rgba(255, 255, 255, 0.9)', boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)' }}
                />
              </div>
            </div>

            {/* Remember Me & Forgot Password */}
            <div className="flex items-center justify-between pt-1">
              <a className="text-sm text-blue-600 hover:text-blue-800 transition-colors font-semibold" href="#">نسيت كلمة المرور؟</a>
              <div className="flex items-center gap-2">
                <label className="text-sm text-slate-600 cursor-pointer font-semibold" htmlFor="remember">تذكرني</label>
                <input className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer" id="remember" type="checkbox"/>
              </div>
            </div>

            {/* Login Button */}
            <button 
              type="submit"
              disabled={isLoading}
              className={`w-full ${isLoading ? 'bg-blue-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'} text-white font-bold rounded-xl py-4 transition-colors flex justify-center items-center gap-2 mt-4 shadow-lg shadow-blue-600/30`}
            >
              <span>{isLoading ? 'جاري التحقق...' : 'تسجيل الدخول'}</span>
              {!isLoading ? (
                <span className="material-symbols-outlined rotate-180 text-[20px]">arrow_forward</span>
              ) : (
                <span className="material-symbols-outlined animate-spin text-[20px]">refresh</span>
              )}
            </button>
          </form>

          {/* Security Badge */}
          <div className="mt-8 flex justify-center items-center gap-2 text-slate-400 text-xs font-semibold">
            <span className="material-symbols-outlined text-[16px]">shield</span>
            <span dir="ltr">End-to-End Encrypted Session</span>
          </div>
        </div>
      </main>
    </div>
  );
}
