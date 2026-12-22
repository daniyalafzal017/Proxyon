'use client';

import { Toaster as SonnerToaster } from 'sonner';

export function Toaster() {
  return (
    <SonnerToaster
      theme="dark"
      position="bottom-right"
      toastOptions={{
        style: {
          background: '#111113',
          border: '1px solid #27272A',
          color: '#FAFAFA',
        },
      }}
    />
  );
}
