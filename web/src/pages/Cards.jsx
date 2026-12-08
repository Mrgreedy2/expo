import { useEffect, useState } from 'react';

import { api, money } from '../api.js';

const controlLabels = {
  online: 'Online payments',
  contactless: 'Contactless',
  international: 'International use',
};

function CardArt({ card }) {
  return (
    <div className={`card-art ${card.kind} ${card.status === 'frozen' ? 'frozen' : ''}`}>
      <div className="art-top">
        <div>
          <span style={{ fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', opacity: 0.75 }}>
            {card.kind} card
          </span>
          <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4 }}>Revolt Bank Wallet</div>
        </div>
        <strong style={{ fontStyle: 'italic' }}>{card.brand}</strong>
      </div>

      <div className="art-number">•••• •••• •••• {card.last4}</div>

      <div className="art-foot">
        <div>
          <span>Card holder</span>
          <strong>{card.holder}</strong>
        </div>
        <div>
          <span>Expires</span>
          <strong>{card.expiry}</strong>
        </div>
        <div>
          <span>Status</span>
          <strong>{card.status === 'frozen' ? 'Frozen' : 'Active'}</strong>
        </div>
      </div>
    </div>
  );
}

export default function Cards() {
  const [cards, setCards] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = () =>
    api('/cards')
      .then((data) => setCards(data.cards))
      .catch((requestError) => setError(requestError.message));

  useEffect(() => {
    load();
  }, []);

  const act = async (card, path, body) => {
    setBusy(card.id + path);
    setError('');
    try {
      await api(`/cards/${card.id}/${path}`, { method: path === 'controls' ? 'PATCH' : 'POST', body });
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 26 }}>Cards</h1>
          <p>Virtual, debit and credit cards. Test details only — no live issuer is connected.</p>
        </div>
      </div>

      {error ? <p className="error">{error}</p> : null}

      <div className="card-grid">
        {cards.map((card) => (
          <section className="stack" key={card.id}>
            <CardArt card={card} />

            {card.kind === 'credit' ? (
              <div className="stat-row">
                <div className="stat">
                  <span>Credit limit</span>
                  <strong>{money(card.creditLimitMinor)}</strong>
                </div>
                <div className="stat">
                  <span>Available credit</span>
                  <strong>{money(card.availableCreditMinor)}</strong>
                </div>
                <div className="stat">
                  <span>Outstanding</span>
                  <strong>{money(card.outstandingMinor)}</strong>
                </div>
              </div>
            ) : null}

            <div className="card">
              <div className="row-actions">
                <button
                  type="button"
                  className={`btn btn-sm ${card.status === 'frozen' ? 'btn-primary' : 'btn-ghost'}`}
                  disabled={busy === card.id + (card.status === 'frozen' ? 'unfreeze' : 'freeze')}
                  onClick={() => act(card, card.status === 'frozen' ? 'unfreeze' : 'freeze')}>
                  {card.status === 'frozen' ? 'Unfreeze card' : 'Freeze card'}
                </button>
              </div>

              <div style={{ marginTop: 16 }}>
                {Object.keys(controlLabels).map((control) => (
                  <label
                    key={control}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '10px 0',
                      borderBottom: '1px solid var(--line)',
                      fontSize: 14,
                      fontWeight: 600,
                    }}>
                    {controlLabels[control]}
                    <input
                      type="checkbox"
                      checked={Boolean(card.controls?.[control])}
                      onChange={(event) =>
                        act(card, 'controls', {
                          controls: { ...card.controls, [control]: event.target.checked },
                        })
                      }
                    />
                  </label>
                ))}
              </div>

              {card.activity?.length ? (
                <div className="list" style={{ marginTop: 12 }}>
                  {card.activity.slice(0, 4).map((item) => (
                    <div className="list-row" key={item.id}>
                      <div className="list-main">
                        <strong>{item.merchant}</strong>
                        <span>{new Date(item.createdAt).toLocaleDateString('en-GB')}</span>
                      </div>
                      <span className="list-amount">{money(item.amountMinor)}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
