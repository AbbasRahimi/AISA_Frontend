import React, { useCallback, useEffect, useState } from 'react';
import apiService from '../../../services/api';
import SearchableSeedPaperSelect from '../seedPaperCitations/SearchableSeedPaperSelect';
import { formatDate } from '../helpers';
import MetamorphicPairForm from './MetamorphicPairForm';
import { describePairParams, normalizeMetamorphicPairsList, promptsForSeed } from './metamorphicUtils';

/**
 * Register / list / delete metamorphic prompt pairs for a seed paper.
 */
function MetamorphicPairsPanel({
  seedPapers,
  prompts,
  seedPapersLoading = false,
  selectedPairId = null,
  onSelectPair = null,
  onPairsChanged = null,
  disabled = false,
}) {
  const [seedPaperId, setSeedPaperId] = useState('');
  const [pairs, setPairs] = useState([]);
  const [loadingPairs, setLoadingPairs] = useState(false);
  const [pairsError, setPairsError] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const seedPrompts = promptsForSeed(prompts, seedPaperId);

  const loadPairs = useCallback(async (paperId) => {
    if (!paperId) {
      setPairs([]);
      setPairsError(null);
      setLoadingPairs(false);
      return;
    }
    setLoadingPairs(true);
    setPairsError(null);
    try {
      const response = await apiService.listMetamorphicPairs({
        seed_paper_id: Number(paperId),
      });
      setPairs(normalizeMetamorphicPairsList(response));
    } catch (err) {
      setPairs([]);
      setPairsError(err?.message || 'Failed to load pairs.');
    } finally {
      setLoadingPairs(false);
    }
  }, []);

  useEffect(() => {
    loadPairs(seedPaperId);
  }, [seedPaperId, loadPairs]);

  const handleSeedChange = (nextId) => {
    setSeedPaperId(nextId || '');
    setDeleteError(null);
    if (onSelectPair) onSelectPair(null);
  };

  const handleCreated = async () => {
    await loadPairs(seedPaperId);
    if (onPairsChanged) onPairsChanged();
  };

  const handleDelete = async (pairId) => {
    setDeleteError(null);
    setDeletingId(pairId);
    try {
      await apiService.deleteMetamorphicPair(pairId);
      if (selectedPairId != null && Number(selectedPairId) === Number(pairId) && onSelectPair) {
        onSelectPair(null);
      }
      await loadPairs(seedPaperId);
      if (onPairsChanged) onPairsChanged();
    } catch (err) {
      setDeleteError(err?.message || 'Failed to delete pair.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="card mb-4">
      <div className="card-header py-2">
        <strong>
          <i className="fas fa-link me-2" aria-hidden="true" />
          Registered prompt pairs
        </strong>
      </div>
      <div className="card-body">
        <p className="text-muted small">
          Link a source prompt to a follow-up prompt under one MR for this seed paper. Compare can then
          attach results to the pair. MR9 stores min citation counts; MR3 can store a max year.
        </p>

        <div className="mb-3">
          <SearchableSeedPaperSelect
            seedPapers={seedPapers}
            selectedSeedPaperId={seedPaperId}
            onSeedPaperChange={handleSeedChange}
            disabled={disabled}
            loading={seedPapersLoading}
            searchInputId="metamorphic-pairs-seed-search"
            selectInputId="metamorphic-pairs-seed-select"
          />
        </div>

        {seedPaperId ? (
          <MetamorphicPairForm
            key={seedPaperId}
            seedPaperId={seedPaperId}
            prompts={seedPrompts}
            disabled={disabled}
            onCreated={handleCreated}
          />
        ) : (
          <div className="alert alert-info py-2">Select a seed paper to register or view pairs.</div>
        )}

        {pairsError && <div className="alert alert-warning py-2">{pairsError}</div>}
        {deleteError && <div className="alert alert-danger py-2">{deleteError}</div>}

        {seedPaperId && (
          <div className="table-responsive">
            <table className="table table-sm table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>MR</th>
                  <th>Source</th>
                  <th>Follow-up</th>
                  <th>Params</th>
                  <th>Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loadingPairs ? (
                  <tr>
                    <td colSpan={7} className="text-muted">
                      Loading pairs…
                    </td>
                  </tr>
                ) : pairs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-muted">
                      No pairs registered for this seed yet.
                    </td>
                  </tr>
                ) : (
                  pairs.map((pair) => {
                    const selected = selectedPairId != null
                      && Number(selectedPairId) === Number(pair.id);
                    return (
                      <tr
                        key={pair.id}
                        className={selected ? 'table-primary' : undefined}
                        style={onSelectPair ? { cursor: 'pointer' } : undefined}
                        onClick={() => {
                          if (!onSelectPair) return;
                          onSelectPair(selected ? null : pair);
                        }}
                      >
                        <td>#{pair.id}</td>
                        <td>
                          <span className="badge bg-secondary">{pair.mr_id}</span>
                        </td>
                        <td>{pair.source_prompt_alias || pair.source_prompt_id}</td>
                        <td>{pair.follow_up_prompt_alias || pair.follow_up_prompt_id}</td>
                        <td className="small">{describePairParams(pair) || '—'}</td>
                        <td className="small">{formatDate(pair.created_at)}</td>
                        <td className="text-end">
                          <button
                            type="button"
                            className="btn btn-outline-danger btn-sm"
                            disabled={disabled || deletingId === pair.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(pair.id);
                            }}
                          >
                            {deletingId === pair.id ? '…' : 'Delete'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            {onSelectPair && pairs.length > 0 && (
              <div className="form-text mt-2">
                Click a row to use that pair in the compare form below.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default MetamorphicPairsPanel;
