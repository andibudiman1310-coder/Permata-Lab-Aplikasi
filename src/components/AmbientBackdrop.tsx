import { useState } from 'react';
import { motion } from 'motion/react';
import modernLabBackdrop from '../assets/images/modern_lab_backdrop_1795226830482.jpg';

export function AmbientBackdrop() {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
    >
      {/* Modern Laboratory Interior Background Image — clearly visible behind elevated cards */}
      {!imgFailed && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6 }}
          className="absolute inset-0"
        >
          <img
            src={modernLabBackdrop}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center scale-[1.02] opacity-[0.88] dark:opacity-[0.72]"
          />
        </motion.div>
      )}

      {/* Light Theme-Tuned Atmospheric Scrim (preserves lab architecture visibility) */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `
            radial-gradient(ellipse 92% 82% at 55% 42%, var(--backdrop-scrim) 0%, var(--backdrop-scrim-edge) 92%),
            linear-gradient(180deg, var(--backdrop-scrim-edge) 0%, var(--backdrop-scrim) 45%, var(--backdrop-scrim-edge) 100%)
          `,
        }}
      />

      {/* Soft Accent Ambient Wash */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `
            radial-gradient(60% 50% at 88% 10%, var(--backdrop-glow-1) 0%, transparent 72%),
            radial-gradient(50% 45% at 18% 92%, var(--backdrop-glow-2) 0%, transparent 72%)
          `,
        }}
      />
    </div>
  );
}
