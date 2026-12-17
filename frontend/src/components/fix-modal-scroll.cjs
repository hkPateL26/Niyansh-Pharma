const fs = require('fs');
const content = fs.readFileSync('D:\\Movies and Web se\\niyansh\\frontend\\src\\components\\AdminChemistApprovals.jsx', 'utf8');

const searchStr = `      {/* PTR & COMPANY-WISE RESTRICTION MODAL (Before Approve & Edit Access) */}
      {ptrModal && createPortal(
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            backdropFilter: 'blur(4px)',
          }}
          onClick={() => !actionLoading && setPtrModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="np-modal-shell"
            style={{
              backgroundColor: 'var(--bg-surface, #ffffff)',
              color: 'var(--text-dark, #0f172a)',
              borderRadius: '14px',
              width: '100%',
              maxWidth: '580px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
              border: '1px solid var(--border-light, #e2e8f0)',
            }}
            onClick={(e) => e.stopPropagation()}
          >`;

const replaceStr = `      {/* PTR & COMPANY-WISE RESTRICTION MODAL (Before Approve & Edit Access) */}
      {ptrModal && createPortal(
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            zIndex: 99999,
            overflow: 'auto',
            padding: '16px',
            backdropFilter: 'blur(4px)',
          }}
          onClick={() => !actionLoading && setPtrModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="np-modal-shell"
            style={{
              backgroundColor: 'var(--bg-surface, #ffffff)',
              color: 'var(--text-dark, #0f172a)',
              borderRadius: '14px',
              width: '100%',
              maxWidth: '580px',
              maxHeight: 'calc(100vh - 32px)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
              border: '1px solid var(--border-light, #e2e8f0)',
              margin: '0 auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >`;

const newContent = content.replace(searchStr, replaceStr);
if (newContent === content) {
  console.log('NO MATCH FOUND!');
} else {
  console.log('MATCH FOUND AND REPLACED!');
  fs.writeFileSync('D:\\Movies and Web se\\niyansh\\frontend\\src\\components\\AdminChemistApprovals.jsx', newContent, 'utf8');
}