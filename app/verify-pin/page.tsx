'use client';

import React, { useState, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

function PinVerificationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const code = searchParams.get('code');

  const [pin, setPin] = useState(['', '', '']);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const inputRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null)
  ];

  const handleChange = (index: number, value: string) => {
    // only allow digits
    const digit = value.replace(/[^0-9]/g, '').slice(-1);
    
    if (value && !digit) return;

    const newPin = [...pin];
    newPin[index] = digit;
    setPin(newPin);

    // Auto-focus next input
    if (digit !== '' && index < 2) {
      inputRefs[index + 1].current?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && pin[index] === '' && index > 0) {
      inputRefs[index - 1].current?.focus();
    } else if (e.key === 'Enter') {
      handleVerify();
    }
  };

  const handleVerify = async () => {
    setError('');
    const fullPin = pin.join('');
    
    if (fullPin.length < 3) {
      setError('يرجى إدخال رمز التأكيد كاملاً');
      return;
    }

    if (!code) {
      setError('كود التدريب مفقود من الرابط');
      return;
    }

    setIsLoading(true);

    try {
      // 1. Verify PIN and fetch trainee in codes table (تأكدنا من جلب الـ id هنا)
      const { data: codeData, error: codeError } = await supabase
        .from('codes')
        .select('id, pin_code, trainees(*)') // <--- التصحيح هنا
        .eq('code', code)
        .single();

      if (codeError || !codeData) {
        setError('حدث خطأ في النظام أو الكود غير صالح');
        setIsLoading(false);
        return;
      }

      if (codeData.pin_code !== fullPin) {
        setError('خطأ في رمز التأكيد');
        setIsLoading(false);
        return;
      }

      const traineeData = codeData.trainees?.[0];
      if (!traineeData) {
        setError('بيانات المتدرب غير موجودة، يرجى التسجيل أولاً');
        setIsLoading(false);
        return;
      }

      // 2. تفعيل الجلسة في جدول المتدربين وتحديث وقت الدخول
      await supabase.from('trainees').update({
        is_session_active: true,
        used_at: new Date().toISOString()
      }).eq('code_id', codeData.id); 

      // 3. مسح رمز الـ PIN من جدول الأكواد بعد استخدامه (حرق الكود)
      await supabase.from('codes').update({
        pin_code: null,
        status: 'used'
      }).eq('id', codeData.id);

      // 4. Log the successful access
      let ip = 'Unknown';
      try {
        const ipRes = await fetch('https://api.ipify.org?format=json');
        const ipData = await ipRes.json();
        ip = ipData.ip;
      } catch (e) {
        console.error('Could not fetch IP', e);
      }

      await supabase.from('access_logs').insert([{
        event_type: 'دخول ناجح للفيديو بـ PIN',
        ip_address: ip,
        device_info: `Trainee: ${traineeData.name}, Code: ${code}`
      }]);

      // 5. Save session to localStorage
      localStorage.setItem('trainee_session', JSON.stringify({
        name: traineeData.name,
        phone: traineeData.phone,
        code: code,
        code_id: codeData.id // إضافة الـ ID للـ session مهم جداً لصفحة الفيديو
      }));

      // 6. Redirect to training video
      router.push('/training-video');
    } catch (err: any) {
      console.error(err);
      setError('حدث خطأ أثناء الاتصال بالخادم');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-background text-on-background min-h-screen flex items-center justify-center font-body-md antialiased overflow-hidden relative selection:bg-primary-container selection:text-on-primary-container" dir="rtl">
      {/* Ambient Gradients matching the design */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden bg-[#e0f2fe]">
        <div className="absolute top-[-20%] left-[-10%] w-[50vw] h-[50vw] bg-white rounded-full blur-[120px]"></div>
        <div className="absolute bottom-[-20%] right-[-10%] w-[40vw] h-[40vw] bg-[#bae6fd] rounded-full blur-[100px] opacity-60"></div>
      </div>

      {/* Main Container */}
      <main className="relative z-10 w-full max-w-[500px] px-6 mx-auto">
        
        {/* Brand / Header */}
        <div className="text-center mb-8 flex flex-col items-center">
          <div className="w-16 h-16 rounded-[24px_8px_24px_8px] bg-white flex items-center justify-center mb-4 shadow-xl shadow-primary/10 border border-primary/5">
            <span className="material-symbols-outlined text-[32px] text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>admin_panel_settings</span>
          </div>
          <h1 className="font-headline-md text-headline-md text-on-surface mb-2">تأكيد الهوية</h1>
          <p className="font-body-md text-body-md text-on-surface-variant max-w-[300px] mx-auto">
            مرحباً بك مجدداً. يرجى إدخال رمز التأكيد (PIN) المكون من 3 أرقام للمتابعة.
          </p>
        </div>

        {/* Glass Card Form */}
        <div className="bg-white rounded-[48px_12px_48px_12px] shadow-[0_20px_40px_rgba(59,130,246,0.08)] border border-[rgba(59,130,246,0.1)] p-8 relative overflow-hidden">
          <div className="space-y-6">
            
            {/* PIN Inputs */}
            <div className="space-y-3">
              <label className="flex items-center gap-2 font-label-md text-label-md text-on-surface-variant mb-4 justify-center">
                <span className="material-symbols-outlined text-[18px]">lock</span>
                رمز التأكيد
              </label>
              
              <div className="flex justify-center gap-4" dir="ltr">
                {[0, 1, 2].map((index) => (
                  <input
                    key={index}
                    ref={inputRefs[index]}
                    type="password"
                    maxLength={1}
                    value={pin[index]}
                    onChange={(e) => handleChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    disabled={isLoading}
                    aria-label={`Digit ${index + 1}`}
                    placeholder="•"
                    className={`w-16 h-16 font-headline-sm text-headline-sm transition-all duration-300 text-center text-[#0f172a] bg-[#f8fafc] border-2 border-transparent border-b-4 border-b-[#cbd5e1] rounded-[16px_16px_4px_4px] focus:outline-none focus:border-[#dbeafe] focus:border-b-[#3b82f6] focus:bg-white focus:shadow-[0_10px_15px_-3px_rgba(59,130,246,0.1)] ${error ? 'border-b-[#ef4444]' : ''}`}
                  />
                ))}
              </div>
              
              {/* Error Message */}
              {error && (
                <div className="text-center mt-4">
                  <span className="text-[#ef4444] font-caption text-caption font-bold bg-[#fecdd3]/50 px-3 py-1 rounded-full">
                    {error}
                  </span>
                </div>
              )}
            </div>

            {/* Submit Action */}
            <div className="pt-4">
              <button 
                onClick={handleVerify}
                disabled={isLoading}
                className={`w-full ${isLoading ? 'bg-primary/70 cursor-not-allowed' : 'bg-primary hover:bg-[#2563eb]'} text-white font-label-md text-label-md py-4 px-6 rounded-xl rounded-tl-sm rounded-br-sm transition-all duration-300 flex items-center justify-center gap-3 shadow-lg shadow-primary/20 hover:shadow-primary/40 transform hover:-translate-y-0.5`} 
                type="button"
              >
                <span>{isLoading ? 'جاري التحقق...' : 'مشاهدة التدريب'}</span>
                {!isLoading ? (
                  <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>play_circle</span>
                ) : (
                  <span className="material-symbols-outlined animate-spin">refresh</span>
                )}
              </button>
            </div>
            
            <div className="text-center mt-6">
              <a className="font-caption text-caption text-primary hover:text-[#2563eb] transition-colors underline-offset-4 hover:underline cursor-pointer">
                نسيت رمز التأكيد؟
              </a>
            </div>
            
          </div>
        </div>
      </main>
    </div>
  );
}

export default function PinVerificationPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center font-body-lg text-primary bg-[#e0f2fe]">جاري التحميل...</div>}>
      <PinVerificationContent />
    </Suspense>
  );
}
