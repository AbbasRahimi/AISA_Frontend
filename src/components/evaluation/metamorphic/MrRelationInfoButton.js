import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getMetamorphicRelation } from './metamorphicUtils';

const PANEL_WIDTH = 288;
const VIEWPORT_MARGIN = 8;

function computeCoords(buttonEl, panelEl) {
  const rect = buttonEl.getBoundingClientRect();
  const width = PANEL_WIDTH;
  let left = rect.left + (rect.width / 2) - (width / 2);
  left = Math.min(
    Math.max(VIEWPORT_MARGIN, left),
    window.innerWidth - width - VIEWPORT_MARGIN,
  );
  const panelHeight = panelEl?.offsetHeight || 240;
  let top = rect.bottom + 6;
  if (top + panelHeight > window.innerHeight - VIEWPORT_MARGIN) {
    const above = rect.top - panelHeight - 6;
    top = above >= VIEWPORT_MARGIN
      ? above
      : Math.max(VIEWPORT_MARGIN, window.innerHeight - panelHeight - VIEWPORT_MARGIN);
  }
  return { top, left, width };
}

function sameCoords(prev, next) {
  return prev
    && prev.top === next.top
    && prev.left === next.left
    && prev.width === next.width;
}

/**
 * Info button for one metamorphic relation. Opens a panel with the relation,
 * the expected output, and the pass thresholds.
 */
function MrRelationInfoButton({ mrId }) {
  const relation = getMetamorphicRelation(mrId);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const buttonRef = useRef(null);
  const panelRef = useRef(null);
  const panelId = useId();

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return undefined;
    }
    function place() {
      if (!buttonRef.current) return;
      const next = computeCoords(buttonRef.current, panelRef.current);
      setCoords((prev) => (sameCoords(prev, next) ? prev : next));
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event) {
      if (buttonRef.current?.contains(event.target)) return;
      if (panelRef.current?.contains(event.target)) return;
      setOpen(false);
    }
    function onKey(event) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  if (!relation) return null;

  return (
    <>
      <button
        type="button"
        ref={buttonRef}
        className="btn btn-link btn-sm p-0 text-secondary lh-1"
        aria-label={`About ${relation.id}: ${relation.name}`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <i className="fas fa-info-circle" aria-hidden="true" />
      </button>
      {open && createPortal(
        <div
          id={panelId}
          ref={panelRef}
          role="dialog"
          tabIndex={-1}
          aria-label={`${relation.id} ${relation.name}`}
          className="card shadow border text-start"
          style={{
            position: 'fixed',
            top: coords?.top ?? 0,
            left: coords?.left ?? 0,
            width: PANEL_WIDTH,
            zIndex: 1080,
            maxHeight: `calc(100vh - ${VIEWPORT_MARGIN * 2}px)`,
            overflowY: 'auto',
            visibility: coords ? 'visible' : 'hidden',
          }}
        >
          <div className="card-body p-2 small">
            <div className="fw-semibold mb-2">
              {relation.id}
              {' — '}
              {relation.name}
            </div>
            <div className="mb-2">
              <div className="text-muted text-uppercase" style={{ fontSize: '0.7rem', letterSpacing: '0.04em' }}>
                Metarelation
              </div>
              {relation.summary}
            </div>
            <div className="mb-2">
              <div className="text-muted text-uppercase" style={{ fontSize: '0.7rem', letterSpacing: '0.04em' }}>
                Expected output
              </div>
              {relation.expected}
            </div>
            <div>
              <div className="text-muted text-uppercase" style={{ fontSize: '0.7rem', letterSpacing: '0.04em' }}>
                Thresholds
              </div>
              {relation.thresholds}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

export default MrRelationInfoButton;
