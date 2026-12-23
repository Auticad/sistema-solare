import { useSyncExternalStore } from 'react';
import type { Space } from '../render/space';

/** Riquadro accanto al puntatore: dati del punto di traiettoria. Con un clic resta fermo e mostra le azioni. */
export function Tip({ space }: { space: Space }) {
  useSyncExternalStore(space.subscribeTip, space.getTipVersion);
  const t = space.tip(); if (!t) return null;
  return (
    <div ref={(el) => { space.tipBox = el; }} className={`tip panel${t.pinned ? ' pinned' : ''}`} role={t.pinned ? 'dialog' : 'tooltip'} aria-label={t.name}>
      <div className="top"><div><b>{t.name}</b><small>{t.type}</small></div>{t.pinned && <button className="x" aria-label="Chiudi riquadro" onClick={() => space.unpin()}>×</button>}</div>
      <dl>{t.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {t.pinned ? (t.id || t.jump) && <div className="group">{t.id && <button className="btn main" onClick={() => space.go(t.id!)}>Raggiungi</button>}{t.jump && <button className="btn" onClick={() => space.jump()}>Vai a questa data</button>}</div>
        : <p className="small">{t.point ? 'Fai clic per fissare il riquadro' : 'Fai clic per raggiungerlo'}</p>}
    </div>
  );
}
