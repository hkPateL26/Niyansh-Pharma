const fs = require('fs');
const content = fs.readFileSync('D:\\Movies and Web se\\niyansh\\frontend\\src\\components\\AdminChemistApprovals.jsx', 'utf8');

const searchStr = `                {/* Search + Select All / Clear */}
                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                  <input
                    type="text"
                    disabled={ptrModal.hidePtr}
                    placeholder="Search company name..."
                    value={ptrModal.companySearch}
                    onChange={(e) => setPtrModal((prev) => ({ ...prev, companySearch: e.target.value }))}
                    style={{
                      flex: 1,
                      padding: '7px 10px',
                      borderRadius: '7px',
                      border: '1px solid var(--border-medium, #cbd5e1)',
                      fontSize: '0.82rem',
                      backgroundColor: 'var(--bg-input, #ffffff)',
                      color: 'var(--text-dark, #0f172a)',
                    }}
                  />
                  <button
                    type="button"
                    disabled={ptrModal.hidePtr}
                    onClick={() => setPtrModal((prev) => ({ ...prev, hiddenPtrCompanies: [] }))}
                    className="btn btn-outline"
                    style={{ padding: '6px 10px', fontSize: '0.76rem', fontWeight: '700' }}
                  >
                    Clear All
                  </button>
                </div>`;

const replaceStr = `                {/* Search + Select All / Clear */}
                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                  <input
                    type="text"
                    disabled={ptrModal.hidePtr}
                    placeholder="Search company name..."
                    value={ptrModal.companySearch}
                    onChange={(e) => setPtrModal((prev) => ({ ...prev, companySearch: e.target.value }))}
                    style={{
                      flex: 1,
                      padding: '7px 10px',
                      borderRadius: '7px',
                      border: '1px solid var(--border-medium, #cbd5e1)',
                      fontSize: '0.82rem',
                      backgroundColor: 'var(--bg-input, #ffffff)',
                      color: 'var(--text-dark, #0f172a)',
                    }}
                  />
                  <button
                    type="button"
                    disabled={ptrModal.hidePtr}
                    onClick={() => {
                      const filtered = allCompanies.filter((co) => !ptrModal.companySearch.trim() || co.toLowerCase().includes(ptrModal.companySearch.trim().toLowerCase()));
                      setPtrModal((prev) => ({
                        ...prev,
                        hiddenPtrCompanies: [...new Set([...prev.hiddenPtrCompanies, ...filtered])],
                      }));
                    }}
                    className="btn btn-outline"
                    style={{ padding: '6px 10px', fontSize: '0.76rem', fontWeight: '700' }}
                  >
                    Select All Visible
                  </button>
                  <button
                    type="button"
                    disabled={ptrModal.hidePtr}
                    onClick={() => setPtrModal((prev) => ({ ...prev, hiddenPtrCompanies: [] }))}
                    className="btn btn-outline"
                    style={{ padding: '6px 10px', fontSize: '0.76rem', fontWeight: '700' }}
                  >
                    Clear All
                  </button>
                </div>`;

const newContent = content.replace(searchStr, replaceStr);
if (newContent === content) {
  console.log('NO MATCH FOUND!');
} else {
  console.log('MATCH FOUND AND REPLACED!');
  fs.writeFileSync('D:\\Movies and Web se\\niyansh\\frontend\\src\\components\\AdminChemistApprovals.jsx', newContent, 'utf8');
}