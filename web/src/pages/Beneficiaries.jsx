import { useEffect, useState } from 'react';

import { api } from '../api.js';

const emptyForm = {
  name: '',
  route: 'domestic',
  bankName: '',
  sortCode: '',
  accountNumber: '',
  country: '',
  address: '',
  currency: 'AED',
};

export default function Beneficiaries() {
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = () =>
    api('/beneficiaries')
      .then((data) => setBeneficiaries(data.beneficiaries))
      .catch((requestError) => setError(requestError.message));

  useEffect(() => {
    load();
  }, []);

  const update = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      if (editingId) {
        await api(`/beneficiaries/${editingId}`, { method: 'PUT', body: form });
        setMessage('Beneficiary updated.');
      } else {
        await api('/beneficiaries', { method: 'POST', body: form });
        setMessage('Beneficiary added.');
      }
      setForm(emptyForm);
      setEditingId(null);
      await load();
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const edit = (beneficiary) => {
    setEditingId(beneficiary.id);
    setForm({
      name: beneficiary.name,
      route: beneficiary.route,
      bankName: beneficiary.bank_name ?? '',
      sortCode: beneficiary.sort_code ?? '',
      accountNumber: beneficiary.account_number ?? '',
      country: beneficiary.country ?? '',
      address: beneficiary.address ?? '',
      currency: beneficiary.currency ?? 'AED',
    });
  };

  const remove = async (beneficiary) => {
    await api(`/beneficiaries/${beneficiary.id}`, { method: 'DELETE' }).catch((requestError) =>
      setError(requestError.message)
    );
    await load();
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 26 }}>Beneficiaries</h1>
          <p>UK transfers need a sort code and account number. International routes ask for an address.</p>
        </div>
      </div>

      <div className="split">
        <section className="card">
          <div className="card-head">
            <h2>{editingId ? 'Edit beneficiary' : 'Add beneficiary'}</h2>
            {editingId ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setEditingId(null);
                  setForm(emptyForm);
                }}>
                Cancel edit
              </button>
            ) : null}
          </div>

          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="name">Recipient name</label>
              <input id="name" className="input" value={form.name} onChange={update('name')} required />
            </div>

            <div className="field">
              <label htmlFor="route">Route</label>
              <select id="route" className="input" value={form.route} onChange={update('route')}>
                <option value="domestic">UK bank transfer</option>
                <option value="international">International transfer</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="bankName">Bank name</label>
              <input id="bankName" className="input" value={form.bankName} onChange={update('bankName')} />
            </div>

            {form.route === 'domestic' ? (
              <div className="split">
                <div className="field">
                  <label htmlFor="sortCode">Sort code</label>
                  <input
                    id="sortCode"
                    className="input"
                    inputMode="numeric"
                    placeholder="203045"
                    value={form.sortCode}
                    onChange={update('sortCode')}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="accountNumber">Account number</label>
                  <input
                    id="accountNumber"
                    className="input"
                    inputMode="numeric"
                    placeholder="30986421"
                    value={form.accountNumber}
                    onChange={update('accountNumber')}
                    required
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="split">
                  <div className="field">
                    <label htmlFor="country">Country code</label>
                    <input
                      id="country"
                      className="input"
                      maxLength={2}
                      placeholder="AE"
                      value={form.country}
                      onChange={update('country')}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="currency">Currency</label>
                    <input id="currency" className="input" value={form.currency} onChange={update('currency')} />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="accountNumber">IBAN or account number</label>
                  <input
                    id="accountNumber"
                    className="input"
                    value={form.accountNumber}
                    onChange={update('accountNumber')}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="address">Beneficiary address</label>
                  <textarea
                    id="address"
                    className="input"
                    rows={2}
                    value={form.address}
                    onChange={update('address')}
                    required
                  />
                </div>
              </>
            )}

            {error ? <p className="error">{error}</p> : null}
            {message ? <p className="success">{message}</p> : null}

            <button className="btn btn-primary btn-block" type="submit">
              {editingId ? 'Save changes' : 'Add beneficiary'}
            </button>
          </form>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Saved beneficiaries</h2>
          </div>
          <div className="list">
            {beneficiaries.length === 0 ? <p className="empty">No beneficiaries yet.</p> : null}
            {beneficiaries.map((beneficiary) => (
              <div className="list-row" key={beneficiary.id}>
                <span className="list-badge">{beneficiary.name.slice(0, 1).toUpperCase()}</span>
                <div className="list-main">
                  <strong>{beneficiary.name}</strong>
                  <span>
                    {beneficiary.route === 'domestic'
                      ? `${beneficiary.bank_name || 'UK bank'} · ${beneficiary.sort_code} · ${beneficiary.account_number}`
                      : `${beneficiary.country} · ${beneficiary.currency} · ${beneficiary.bank_name || 'International'}`}
                  </span>
                </div>
                <div className="row-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => edit(beneficiary)}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(beneficiary)}>
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
