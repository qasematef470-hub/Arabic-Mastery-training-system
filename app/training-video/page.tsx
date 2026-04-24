'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

/**
 * Converts a YouTube URL to its embed format.
 * Supports youtu.be/ID, youtube.com/watch?v=ID, and youtube.com/embed/ID
 */
function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    let videoId: string | null = null;

    if (u.hostname === 'youtu.be') {
      videoId = u.pathname.slice(1);
    } else if (u.hostname.includes('youtube.com')) {
      if (u.pathname.startsWith('/embed/')) {
        return url; // already embed
      }
      videoId = u.searchParams.get('v');
    }

    if (videoId) {
      return `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`;
    }
  } catch {
    // not a valid URL
  }
  return null;
}

function isYouTubeUrl(url: string): boolean {
  return url.includes('youtu.be') || url.includes('youtube.com');
}

export default function TrainingVideoPage() {
  const router = useRouter();
  const [session, setSession] = useState<{ name: string; phone: string; code: string } | null>(null);
  const [video, setVideo] = useState<{ title: string; bunny_url: string; description?: string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // 1. Security Check — must have a trainee session
    const storedSession = localStorage.getItem('trainee_session');
    if (!storedSession) {
      router.replace('/');
      return;
    }

    let parsedSession: any;
    try {
      parsedSession = JSON.parse(storedSession);
      setSession(parsedSession);
    } catch {
      router.replace('/');
      return;
    }

    // 2. Verify Session validity with Supabase
    const verifySession = async () => {
      if (!parsedSession.code_id) {
        localStorage.clear();
        router.replace('/');
        return;
      }

      // أ. جلب بيانات المدرس والتأكد إن جلسته نشطة
      const { data: traineeData, error: traineeError } = await supabase
        .from('trainees')
        .select('*')
        .eq('code_id', parsedSession.code_id)
        .single();

      if (traineeError || !traineeData || traineeData.is_session_active !== true) {
        console.error("Trainee session invalid or not active");
        localStorage.clear();
        router.replace('/');
        return;
      }

      // ب. جلب بيانات الكود للتأكد من حالته ومعرفة رقم الفيديو (video_id)
      const { data: codeData, error: codeError } = await supabase
        .from('codes')
        .select('*')
        .eq('id', parsedSession.code_id)
        .single();

      // نقبل حالة 'used' أو 'pending_pin' (لو دخل عن طريق الـ PIN)
      if (codeError || !codeData || (codeData.status !== 'used' && codeData.status !== 'pending_pin')) {
        console.error("Code status invalid");
        localStorage.clear();
        router.replace('/');
        return;
      }

      // ج. إذا كانت كل البيانات صحيحة، نجلب الفيديو المرتبط بهذا الكود تحديداً
      fetchVideo(codeData.video_id);
    };

    // 3. Invalidate Session on Tab Close / Unmount / Refresh
    const invalidateSession = async () => {
      // إغلاق الجلسة فقط، دون المساس بحالة الكود ('used')
      try {
        const headers = new Headers();
        headers.append('apikey', supabaseKey);
        headers.append('Authorization', `Bearer ${supabaseKey}`);
        headers.append('Content-Type', 'application/json');

        if (parsedSession.code_id) {
          fetch(`${supabaseUrl}/rest/v1/trainees?code_id=eq.${parsedSession.code_id}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ is_session_active: false }),
            keepalive: true
          });
        }
      } catch (e) {
        console.error('Failed to invalidate session');
      }
    };

    // إضافة Event Listener لمراقبة إغلاق الصفحة أو الـ Refresh
    window.addEventListener('beforeunload', invalidateSession);

    // 4. Fetch Video Data (Specific to the code's video_id)
    const fetchVideo = async (vidId: string) => {
      try {
        const { data, error } = await supabase
          .from('videos')
          .select('*')
          .eq('id', vidId)
          .single();

        if (!error && data) {
          setVideo(data);
        } else {
          console.error('Failed to fetch video:', error);
        }
      } catch (err) {
        console.error('Unexpected error fetching video:', err);
      } finally {
        setIsLoading(false);
      }
    };

    verifySession();

    return () => {
      window.removeEventListener('beforeunload', invalidateSession);
    };
  }, [router]);

  // Build the correct iframe src
  const getIframeSrc = (): string => {
    if (!video?.bunny_url) return '';
    if (isYouTubeUrl(video.bunny_url)) {
      return getYouTubeEmbedUrl(video.bunny_url) || video.bunny_url;
    }
    return video.bunny_url;
  };

  if (isLoading || !session) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center" dir="rtl">
        <div className="flex flex-col items-center gap-4">
          <span className="material-symbols-outlined animate-spin text-[48px] text-blue-400">refresh</span>
          <p className="text-slate-400 text-sm">جاري التحقق من الهوية وتحميل الفيديو...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white relative overflow-hidden select-none" dir="rtl">

      {/* Ambient Background Gradients */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <div className="absolute -top-[30%] -right-[15%] w-[60%] h-[60%] rounded-full bg-blue-600/8 blur-[150px]"></div>
        <div className="absolute bottom-[0%] -left-[20%] w-[50%] h-[50%] rounded-full bg-indigo-500/6 blur-[120px]"></div>
      </div>

      {/* Watermark Keyframes */}
      <style dangerouslySetInnerHTML={{
        __html: `
        @keyframes diagonal-scroll {
          0%   { transform: translate(0%, 0%); }
          100% { transform: translate(-50%, -50%); }
        }
        .wm-grid-scroll {
          animation: diagonal-scroll 40s linear infinite;
        }
      `}} />

      {/* Top Header — trainee name only */}
      <header className="relative z-20 flex items-center justify-between px-6 md:px-12 py-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-blue-500/20 border border-blue-500/30 flex items-center justify-center">
            <span className="material-symbols-outlined text-blue-400 text-lg">person</span>
          </div>
          <span className="text-slate-300 text-sm font-medium">{session.name}</span>
        </div>
        <div className="text-slate-600 text-xs tracking-wider font-mono">EduSecure</div>
      </header>

      {/* Main Content — Centered */}
      <main className="relative z-10 flex flex-col items-center justify-center px-4 md:px-8 pb-16 max-w-[1100px] mx-auto">

        {/* Video Title & Description */}
        <div className="text-center mb-8 mt-4 md:mt-0">
          <h1 className="text-2xl md:text-4xl font-bold text-white tracking-tight mb-3 leading-snug">
            {video?.title || 'فيديو التدريب'}
          </h1>
          {video?.description && (
            <p className="text-slate-400 text-sm md:text-base max-w-2xl mx-auto leading-relaxed">
              {video.description}
            </p>
          )}
        </div>

        {/* Cinematic Video Player */}
        <section className="relative w-full aspect-video rounded-2xl overflow-hidden shadow-[0_0_80px_-20px_rgba(59,130,246,0.15)] border border-white/5 bg-black">

          {/* Video iframe */}
          {video?.bunny_url ? (
            <iframe
              src={getIframeSrc()}
              className="w-full h-full border-0 absolute inset-0 z-10"
              allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            ></iframe>
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-500">
              <div className="flex flex-col items-center gap-3">
                <span className="material-symbols-outlined text-[48px]">videocam_off</span>
                <p>لا يوجد فيديو متاح حالياً</p>
              </div>
            </div>
          )}

          {/* Subtle Vignette */}
          <div className="absolute inset-0 pointer-events-none z-20" style={{
            background: 'radial-gradient(ellipse at center, transparent 60%, rgba(0,0,0,0.3) 100%)'
          }}></div>

          {/* Dynamic Watermark Grid Overlay */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none z-30">
            <div className="wm-grid-scroll" style={{ width: '200%', height: '200%', position: 'absolute', top: '-50%', left: '-50%' }}>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gridTemplateRows: 'repeat(5, 1fr)',
                width: '100%',
                height: '100%',
                gap: '0',
              }}>
                {Array.from({ length: 15 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-center"
                    style={{ transform: 'rotate(-45deg)' }}
                  >
                    <span className="text-white/40 text-2xl font-bold whitespace-nowrap tracking-wider select-none" style={{ opacity: 0.4, textShadow: '1px 1px 3px rgba(0,0,0,0.7)' }}>
                      {session.name} - {session.phone}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </section>

        {/* Security Notice */}
        <div className="mt-6 flex items-center gap-2 text-slate-600 text-xs">
          <span className="material-symbols-outlined text-sm">lock</span>
          <span>هذا المحتوى محمي ومسجل بهويتك — لا تقم بمشاركة الرابط أو تسجيل الشاشة</span>
        </div>

      </main>
    </div>
  );
}
