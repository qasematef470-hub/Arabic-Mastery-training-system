'use client';
import React, { useState, Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const code = searchParams.get('code');

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [specialty, setSpecialty] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function checkCode() {
      if (!code) {
        router.push('/');
        return;
      }

      try {
        const { data, error } = await supabase
          .from('codes')
          .select('status')
          .eq('code', code)
          .single();

        if (error || !data || data.status !== 'new') {
          router.push('/');
          return;
        }

        if (isMounted) {
          setIsChecking(false);
        }
      } catch (err) {
        console.error('Error checking code:', err);
        router.push('/');
      }
    }

    checkCode();

    return () => {
      isMounted = false;
    };
  }, [code, router]);

  if (isChecking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-primary font-body-lg" dir="rtl">
        <span className="material-symbols-outlined animate-spin text-5xl mb-4" style={{ animation: 'spin 1s linear infinite' }}>refresh</span>
        <p className="text-on-background font-headline-sm">جاري التحقق من الصلاحية...</p>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!code) {
      setError('كود التدريب غير صالح أو مفقود من الرابط');
      return;
    }

    if (!fullName || !phone || !specialty) {
      setError('يرجى تعبئة جميع الحقول');
      return;
    }

    setIsLoading(true);

    try {
      // Get IP Address
      let ip = 'unknown';
      try {
        const ipRes = await fetch('https://api.ipify.org?format=json');
        if (ipRes.ok) {
          const ipData = await ipRes.json();
          ip = ipData.ip;
        }
      } catch (err) {
        console.warn('Failed to fetch IP', err);
      }

      const deviceInfo = navigator.userAgent;

      // 1. Fetch the code row ID from the codes table
      const { data: codeData, error: codeError } = await supabase
        .from('codes')
        .select('id')
        .eq('code', code)
        .single();

      if (codeError || !codeData) {
        console.error('Failed to find code:', codeError);
        throw new Error('الكود غير موجود أو غير صالح');
      }

      // 2. Insert trainee with code_id (UUID FK), NOT the string code
      const { error: insertError } = await supabase.from('trainees').insert([
        {
          code_id: codeData.id,
          name: fullName,
          phone: phone,
          subject: specialty,
          ip_address: ip,
          device_info: deviceInfo,
          is_session_active: true, // <--- السطر ده هو مفتاح الدخول للفيديو
          used_at: new Date().toISOString() // <--- السطر ده عشان الوقت يظهر في الداشبورد
        }
      ]);

      if (insertError) {
        console.error('Failed to insert trainee:', insertError);
        throw insertError;
      }

      // 3. Update code status to 'used' by its UUID id
      const { error: updateError } = await supabase
        .from('codes')
        .update({ status: 'used' })
        .eq('id', codeData.id);

      if (updateError) {
        console.error('Failed to update code status:', updateError);
        throw updateError;
      }

      // Save session info to localStorage for the video player
      localStorage.setItem('trainee_session', JSON.stringify({
        name: fullName,
        phone: phone,
        code: code,
        code_id: codeData.id
      }));

      // 4. Redirect to training video only after all 3 steps succeed
      router.push('/training-video');
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'حدث خطأ أثناء حفظ البيانات، يرجى المحاولة لاحقاً');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-background text-on-background min-h-screen flex items-center justify-center relative overflow-hidden font-body-lg text-body-lg" dir="rtl">
      {/* Background Gradient */}
      <div
        className="absolute inset-0 z-0 pointer-events-none"
        style={{ background: 'radial-gradient(circle at center, rgba(14, 165, 233, 0.08) 0%, rgba(240, 249, 255, 1) 70%)' }}
      ></div>

      <main className="relative z-10 w-full max-w-[500px] px-6 mx-auto">
        <div className="bg-white/90 backdrop-blur-[20px] border border-white rounded-[40px_12px_40px_12px] shadow-[0_30px_60px_-15px_rgba(14,165,233,0.15),_0_10px_30px_-10px_rgba(14,165,233,0.1)] p-8 flex flex-col gap-6">

          <div className="text-center space-y-sm">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-[20px_8px_20px_8px] bg-primary-container mb-4 shadow-sm">
              <span className="material-symbols-outlined text-primary text-3xl">how_to_reg</span>
            </div>
            <h1 className="font-headline-md text-headline-md text-on-surface">أهلاً بك! خطوة أخيرة للبدء</h1>
            <p className="font-body-md text-body-md text-on-surface-variant">يرجى استكمال بياناتك لتأمين الدخول</p>
          </div>

          <form className="flex flex-col gap-md mt-sm" onSubmit={handleSubmit}>
            {error && (
              <div className="text-error text-center font-caption text-caption bg-error/10 p-2 rounded-lg">
                {error}
              </div>
            )}

            <div className="space-y-xs relative">
              <label className="font-label-md text-label-md text-on-surface-variant block" htmlFor="fullName">الاسم بالكامل</label>
              <div className="relative">
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                  <span className="material-symbols-outlined text-outline">person</span>
                </div>
                <input
                  className="w-full bg-surface border border-outline-variant rounded-[20px_8px_20px_8px] py-3 pr-10 pl-4 text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all placeholder-outline/70 font-body-md text-body-md shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]"
                  id="fullName"
                  name="fullName"
                  placeholder="أدخل اسمك الكامل"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-xs relative">
              <label className="font-label-md text-label-md text-on-surface-variant block" htmlFor="phone">رقم الهاتف (واتساب)</label>
              <div className="relative">
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                  <span className="material-symbols-outlined text-outline">phone_iphone</span>
                </div>
                <input
                  className="w-full bg-surface border border-outline-variant rounded-[20px_8px_20px_8px] py-3 pr-10 pl-4 text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all placeholder-outline/70 font-body-md text-body-md shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]"
                  dir="ltr"
                  id="phone"
                  name="phone"
                  placeholder="أدخل رقم هاتفك"
                  style={{ textAlign: 'right' }}
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-xs relative">
              <label className="font-label-md text-label-md text-on-surface-variant block" htmlFor="specialty">التخصص</label>
              <div className="relative">
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none z-10">
                  <span className="material-symbols-outlined text-outline">school</span>
                </div>
                <select
                  className="w-full bg-surface border border-outline-variant rounded-[20px_8px_20px_8px] py-3 pr-10 pl-10 text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all appearance-none font-body-md text-body-md cursor-pointer shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]"
                  id="specialty"
                  name="specialty"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  required
                >
                  <option className="bg-surface" disabled value="">اختر التخصص</option>
                  <option className="bg-surface" value="arabic">لغة عربية</option>
                  <option className="bg-surface" value="math">رياضيات</option>
                  <option className="bg-surface" value="science">علوم</option>
                </select>
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <span className="material-symbols-outlined text-outline">expand_more</span>
                </div>
              </div>
            </div>

            <button
              className={`w-full ${isLoading ? 'bg-primary/70 cursor-not-allowed' : 'bg-primary hover:bg-primary/90'} text-on-primary font-label-md text-label-md py-4 rounded-[24px_8px_24px_8px] transition-colors mt-sm flex items-center justify-center gap-2 shadow-[0_8px_16px_-4px_rgba(14,165,233,0.3)]`}
              type="submit"
              disabled={isLoading}
            >
              <span>{isLoading ? 'جاري التحضير...' : 'بدء التدريب الآن'}</span>
              {!isLoading ? (
                <span className="material-symbols-outlined" style={{ transform: 'rotate(180deg)' }}>arrow_forward</span>
              ) : (
                <span className="material-symbols-outlined animate-spin" style={{ animation: 'spin 1s linear infinite' }}>refresh</span>
              )}
            </button>
          </form>

          <div className="mt-4 flex justify-center items-center gap-2 font-caption text-caption text-on-surface-variant">
            <span className="material-symbols-outlined text-sm">lock</span>
            <span>بياناتك مشفرة ومؤمنة بالكامل</span>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-background text-primary font-body-lg">جاري التحميل...</div>}>
      <RegisterContent />
    </Suspense>
  );
}
