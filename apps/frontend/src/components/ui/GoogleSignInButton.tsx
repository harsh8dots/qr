'use client';

import React, { useEffect, useRef } from 'react';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              width?: number;
              text?: 'signin_with' | 'signup_with' | 'continue_with';
              shape?: 'rectangular' | 'pill';
            }
          ) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  mode?: 'signin_with' | 'signup_with' | 'continue_with';
  onToken: (idToken: string) => Promise<void>;
  onError?: (message: string) => void;
}

export function GoogleSignInButton({
  mode = 'continue_with',
  onToken,
  onError,
}: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? '';

  useEffect(() => {
    if (!clientId) return;

    const renderButton = () => {
      if (!containerRef.current || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response.credential) {
            void onToken(response.credential);
          } else {
            onError?.('Google Sign-In did not return a credential');
          }
        },
      });
      containerRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(containerRef.current, {
        theme: 'outline',
        size: 'large',
        width: 360,
        text: mode,
        shape: 'rectangular',
      });
    };

    if (window.google?.accounts?.id) {
      renderButton();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', renderButton);
      return () => existing.removeEventListener('load', renderButton);
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = renderButton;
    script.onerror = () => onError?.('Failed to load Google Sign-In script');
    document.head.appendChild(script);

    return () => {
      script.onload = null;
    };
  }, [clientId, mode, onToken, onError]);

  if (!clientId) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
        Google Sign-In unavailable in local env (set{' '}
        <code className="font-mono text-slate-700 dark:text-slate-300">
          NEXT_PUBLIC_GOOGLE_CLIENT_ID
        </code>{' '}
        to enable)
      </div>
    );
  }

  return (
    <div className="flex w-full justify-center">
      <div ref={containerRef} className="min-h-[44px]" />
    </div>
  );
}
