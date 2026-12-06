import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

// Aviso fijo cuando el dispositivo pierde la conexión
export default function OfflineBanner() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  return (
    <AnimatePresence>
      {!online && (
        <motion.div className="offline" role="status"
          initial={{ y: -60 }} animate={{ y: 0 }} exit={{ y: -60 }}
          transition={{ type: 'spring', stiffness: 400, damping: 34 }}>
          Sin conexión. Seguiremos en cuanto vuelva la señal.
        </motion.div>
      )}
    </AnimatePresence>
  );
}
