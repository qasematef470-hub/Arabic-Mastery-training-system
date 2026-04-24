'use client';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

const CodeEntryPortal = () => {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [isBlocked, setIsBlocked] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  useEffect(() => {
    localStorage.removeItem('trainee_session');
  }, []);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isBlocked) {
      setError('لقد تم حظر وصولك لتجاوز عدد المحاولات المسموحة');
      return;
    }

    if (!code.trim()) {
      setError('يرجى إدخال الكود');
      return;
    }

    setIsLoading(true);

    try {
      const { data, error: fetchError } = await supabase
        .from('codes')
        .select('status')
        .eq('code', code)
        .single();

      if (fetchError || !data) {
        // Case A: Code not found
        const newAttempts = attempts + 1;
        setAttempts(newAttempts);

        let ip = 'Unknown';
        try {
          const ipRes = await fetch('https://api.ipify.org?format=json');
          const ipData = await ipRes.json();
          ip = ipData.ip;
        } catch (e) {}

        const { data: existingAlert } = await supabase
          .from('security_alerts')
          .select('*')
          .eq('ip_address', ip)
          .single();

        if (existingAlert) {
          await supabase.from('security_alerts').update({
            attempt_count: (existingAlert.attempt_count || 0) + 1,
            last_attempt: new Date().toISOString()
          }).eq('ip_address', ip);
        } else {
          await supabase.from('security_alerts').insert([{
            ip_address: ip,
            attempt_count: 1,
            last_attempt: new Date().toISOString()
          }]);
        }
        
        if (newAttempts >= 3 || (existingAlert && existingAlert.attempt_count >= 2)) {
          setIsBlocked(true);
          setError('لقد تم حظر وصولك لتجاوز عدد المحاولات المسموحة');
        } else {
          setError('هذا الكود غير صحيح');
        }
        setIsLoading(false);
        return;
      }

      // Found the code
      setAttempts(0); // reset attempts on success
      const { status } = data;

      if (status === 'new') {
        // Case B: Status is 'new' -> Redirect to Registration Form
        router.push(`/register?code=${code}`);
      } else if (status === 'used') {
        // Case C: Status is 'used'
        setError('عفواً، هذا الكود تم استخدامه مسبقاً');
      } else if (status === 'pending_pin') {
        // Case D: Status is 'pending_pin' -> Switch UI to PIN Verification
        router.push(`/verify-pin?code=${code}`);
      } else {
        setError('حالة الكود غير معروفة');
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال بالسيرفر');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div 
      className="bg-background text-on-background min-h-screen flex items-center justify-center relative overflow-hidden font-body-md" 
      dir="rtl"
    >
      {/* Abstract Background Gradients */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-[20%] -left-[10%] w-[60%] h-[60%] bg-primary-fixed/40 blur-[120px] rounded-full"></div>
        <div className="absolute top-[50%] -right-[10%] w-[50%] h-[50%] bg-tertiary-fixed/40 blur-[100px] rounded-full"></div>
        <div className="absolute top-[20%] right-[20%] w-[30%] h-[30%] bg-secondary-fixed/30 blur-[80px] rounded-full"></div>
      </div>

      {/* Main Content Canvas */}
      <main className="relative z-10 w-full max-w-[540px] px-6 mx-auto">
        
        {/* Logo Area */}
        <div className="text-center mb-lg">
          <h1 className="font-display-lg text-display-lg text-primary tracking-tighter">
            EduSecure
          </h1>
        </div>

        {/* Floating Card */}
        <div className="bg-surface/80 backdrop-blur-[24px] border border-white/50 border-l-4 border-l-primary rounded-[40px_8px_40px_8px] shadow-[0_20px_40px_-15px_rgba(0,90,194,0.15)] p-8 relative overflow-hidden">
          
          {/* Subtle Inner Glow */}
          <div className="absolute inset-0 bg-gradient-to-br from-white/40 to-transparent pointer-events-none"></div>
          
          <div className="relative z-10">
            <header className="text-center mb-margin">
              <h2 className="font-headline-md text-headline-md text-on-surface mb-sm">
                منصة التدريب الاحترافي
              </h2>
              <p className="font-body-lg text-body-lg text-on-surface-variant">
                يرجى إدخل كود التدريب للبدء
              </p>
            </header>

            <form className="space-y-md" onSubmit={handleVerify}>
              {/* Secure Input Field */}
              <div className="relative group">
                <label className="sr-only" htmlFor="training-code">
                  كود التدريب
                </label>
                <div className="absolute inset-y-0 right-0 pr-sm flex items-center pointer-events-none text-outline group-focus-within:text-primary transition-colors">
                  <span className="material-symbols-outlined">vpn_key</span>
                </div>
                
                <input 
                  className={`w-full bg-surface-container-lowest border-2 ${error ? 'border-error' : 'border-surface-variant'} text-on-surface font-body-lg text-body-lg rounded-[20px_4px_20px_4px] py-sm pr-12 pl-sm focus:outline-none ${error ? 'focus:border-error focus:ring-error/10' : 'focus:border-primary focus:ring-primary/10'} placeholder:text-outline-variant transition-all text-center tracking-widest shadow-inner shadow-surface-variant/20`}
                  dir="ltr" 
                  id="training-code" 
                  name="training-code" 
                  placeholder="أدخل الكود المكون من 6-8 أرقام" 
                  type="text" 
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  disabled={isBlocked || isLoading}
                />
                
                {/* Error State Placeholder */}
                {error && (
                  <div className="flex items-center gap-xs mt-xs text-error">
                    <span className="material-symbols-outlined text-[16px]">error</span>
                    <span className="font-caption text-caption">{error}</span>
                  </div>
                )}
              </div>

              {/* Action Button */}
              <button 
                className={`w-full ${isBlocked || isLoading ? 'bg-outline text-surface-variant cursor-not-allowed' : 'bg-primary text-on-primary hover:bg-on-primary-fixed hover:text-white hover:shadow-lg hover:shadow-primary/40 transform hover:-translate-y-0.5'} font-label-md text-label-md rounded-[20px_4px_20px_4px] py-sm px-md flex items-center justify-center gap-sm transition-all shadow-md`}
                type="submit"
                disabled={isBlocked || isLoading}
              >
                <span>{isLoading ? 'جاري التحقق...' : 'تأكيد ومتابعة'}</span>
                {!isLoading && <span className="material-symbols-outlined">arrow_forward</span>}
                {isLoading && <span className="material-symbols-outlined animate-spin" style={{ animation: 'spin 1s linear infinite' }}>refresh</span>}
              </button>
            </form>

            <footer className="mt-lg text-center">
              <p className="font-caption text-caption text-outline">
                مدعوم بواسطة تقنية التشفير المتقدمة <br />
                <span className="inline-flex items-center gap-xs mt-xs text-primary font-medium">
                  <span className="material-symbols-outlined text-[14px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                    lock
                  </span>
                  اتصال آمن
                </span>
              </p>
            </footer>
          </div>
        </div>
      </main>
    </div>
  );
};

export default CodeEntryPortal;
