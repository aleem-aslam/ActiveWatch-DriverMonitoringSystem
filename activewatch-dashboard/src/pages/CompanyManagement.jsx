
import React, { useEffect, useState } from 'react';

import {
  Building2,
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Pencil,
  Eye,
  X,
  Users,
  Power,
  CalendarDays,
  AlertCircle
} from 'lucide-react';

import {
  collection,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  serverTimestamp,
  query,
  where
} from 'firebase/firestore';

import { db } from '../firebase';

import './CompanyManagement.css';

export default function CompanyManagement() {

  const [companies, setCompanies] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [adminsAvailable, setAdminsAvailable] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modal, setModal] = useState(null);
  const [selectedCompany, setSelectedCompany] = useState(null);

  const [companyName, setCompanyName] = useState('');

  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [message, setMessage] = useState('');

  // ==========================================
  // LOAD FIRESTORE DATA
  // ==========================================

  const fetchCompanies = async () => {

    setLoading(true);
    setError('');

    try {

      const results = await Promise.allSettled([

        getDocs(collection(db, 'companies')),

        getDocs(
          query(
            collection(db, 'admins'),
            where('accountType', '==', 'company_admin')
          )
        )

      ]);

      const companyResult = results[0];
      const adminResult = results[1];

      if (companyResult.status === 'fulfilled') {

        const companyData = companyResult.value.docs.map(
          (document) => ({
            ...document.data(),
            documentId: document.id
          })
        );

        companyData.sort((a, b) =>
          (a.name || '').localeCompare(b.name || '')
        );

        setCompanies(companyData);

      } else {

        console.error(companyResult.reason);

        setError('Unable to load companies from Firestore.');

      }

      if (adminResult.status === 'fulfilled') {

        setAdmins(
          adminResult.value.docs.map((document) => ({
            ...document.data(),
            documentId: document.id
          }))
        );

        setAdminsAvailable(true);

      } else {

        setAdmins([]);
        setAdminsAvailable(false);

        console.error(adminResult.reason);

      }

    } catch (err) {

      console.error(err);

      setError('Unable to connect to Firestore.');

    } finally {

      setLoading(false);

    }

  };

  useEffect(() => {
    fetchCompanies();
  }, []);

  // ==========================================
  // COMPANY STATISTICS
  // ==========================================

  const totalCompanies = companies.length;

  const activeCompanies = companies.filter(
    (company) => company.active === true
  ).length;

  const inactiveCompanies = companies.filter(
    (company) => company.active === false
  ).length;

  const getCompanyAdmins = (company) => {

    return admins.filter(
      (admin) =>
        admin.companyId === company.documentId
    );

  };

  // ==========================================
  // SEARCH AND FILTER
  // ==========================================

  const filteredCompanies = companies.filter((company) => {

    const searchValue = search.trim().toLowerCase();

    const matchesSearch =
      (company.name || '').toLowerCase().includes(searchValue) ||
      company.documentId.toLowerCase().includes(searchValue);

    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && company.active === true) ||
      (statusFilter === 'inactive' && company.active === false);

    return matchesSearch && matchesStatus;

  });

  // ==========================================
  // FORMAT FIRESTORE TIMESTAMP
  // ==========================================

  const formatDate = (timestamp) => {

    if (!timestamp || typeof timestamp.toDate !== 'function') {
      return 'Not available';
    }

    return timestamp.toDate().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

  };

  // ==========================================
  // MODAL CONTROLS
  // ==========================================

  const openAddModal = () => {

    setSelectedCompany(null);
    setCompanyName('');
    setFormError('');
    setMessage('');
    setModal('add');

  };

  const openEditModal = (company) => {

    setSelectedCompany(company);
    setCompanyName(company.name || '');
    setFormError('');
    setMessage('');
    setModal('edit');

  };

  const openViewModal = (company) => {

    setSelectedCompany(company);
    setFormError('');
    setModal('view');

  };

  const openStatusModal = (company) => {

    setSelectedCompany(company);
    setFormError('');
    setMessage('');
    setModal('status');

  };

  const closeModal = () => {

    if (saving) return;

    setModal(null);
    setSelectedCompany(null);
    setCompanyName('');
    setFormError('');

  };

  useEffect(() => {

    const handleEscape = (event) => {

      if (event.key === 'Escape' && !saving) {
        setModal(null);
        setSelectedCompany(null);
        setFormError('');
      }

    };

    document.addEventListener('keydown', handleEscape);

    return () =>
      document.removeEventListener('keydown', handleEscape);

  }, [saving]);

  // ==========================================
  // CREATE OR EDIT COMPANY
  // ==========================================

  const handleSaveCompany = async (event) => {

    event.preventDefault();

    if (saving) return;

    setFormError('');
    setMessage('');

    const name = companyName.trim();

    if (!name) {
      setFormError('Please enter a company name.');
      return;
    }

    const duplicate = companies.some((company) =>
      (company.name || '').trim().toLowerCase() ===
        name.toLowerCase() &&
      company.documentId !== selectedCompany?.documentId
    );

    if (duplicate) {
      setFormError('A company with this name already exists.');
      return;
    }

    setSaving(true);

    try {

      if (modal === 'add') {

        // Generate a new unique Firestore document ID.
        // Existing company documents remain unchanged.

        const companyRef = doc(collection(db, 'companies'));

        await setDoc(companyRef, {

          id: companyRef.id,
          name: name,
          active: true,
          createdAt: serverTimestamp()

        });

        setMessage('Company registered successfully.');

      } else if (modal === 'edit' && selectedCompany) {

        const companyRef = doc(
          db,
          'companies',
          selectedCompany.documentId
        );

        // Update only the company name.

        await updateDoc(companyRef, {
          name: name
        });

        setMessage('Company updated successfully.');

      }

      setModal(null);
      setSelectedCompany(null);
      setCompanyName('');

      await fetchCompanies();

    } catch (err) {

      console.error('Company save error:', err);

      setFormError(
        err.code === 'permission-denied'
          ? 'You do not have permission to save companies.'
          : 'Unable to save company. Please try again.'
      );

    } finally {

      setSaving(false);

    }

  };

  // ==========================================
  // ACTIVATE OR DEACTIVATE COMPANY
  // ==========================================

  const handleStatusChange = async () => {

    if (!selectedCompany || saving) return;

    setSaving(true);
    setFormError('');

    try {

      const nextStatus = selectedCompany.active !== true;

      await updateDoc(
        doc(
          db,
          'companies',
          selectedCompany.documentId
        ),
        {
          active: nextStatus
        }
      );

      setMessage(
        nextStatus
          ? 'Company activated successfully.'
          : 'Company marked as inactive successfully.'
      );

      setModal(null);
      setSelectedCompany(null);

      await fetchCompanies();

    } catch (err) {

      console.error('Company status error:', err);

      setFormError(
        'Unable to update company status. Check your permissions.'
      );

    } finally {

      setSaving(false);

    }

  };

  // ==========================================
  // USER INTERFACE
  // ==========================================

  return (

    <div className="cm-page">

      {/* PAGE HEADER */}

      <div className="cm-page-header">

        <div className="cm-heading">

          <div className="cm-heading-icon">
            <Building2 size={26} />
          </div>

          <div>

            <span className="cm-eyebrow">
              SUPER ADMINISTRATION
            </span>

            <h1>Company Management</h1>

            <p>
              Manage and monitor registered fleet organizations.
            </p>

          </div>

        </div>

        <div className="cm-header-actions">

          <button
            type="button"
            className="cm-secondary-btn"
            onClick={fetchCompanies}
            disabled={loading || saving}
          >

            <RefreshCw
              size={17}
              className={loading ? 'cm-spinning' : ''}
            />

            Refresh

          </button>

          <button
            type="button"
            className="cm-primary-btn"
            onClick={openAddModal}
            disabled={loading || saving || Boolean(error)}
          >

            <Plus size={19} />

            Add Company

          </button>

        </div>

      </div>


      {/* SUCCESS MESSAGE */}

      {message && (

        <div className="cm-success-message" role="status">

          <CheckCircle2 size={19} />

          <span>{message}</span>

          <button
            type="button"
            onClick={() => setMessage('')}
            aria-label="Dismiss message"
          >
            <X size={17} />
          </button>

        </div>

      )}


      {/* ERROR MESSAGE */}

      {error && (

        <div className="cm-error-message" role="alert">

          <AlertCircle size={19} />

          {error}

        </div>

      )}


      {/* STATISTICS */}

      <div className="cm-stats-grid">

        <div className="cm-stat-card">

          <div className="cm-stat-icon teal">
            <Building2 size={23} />
          </div>

          <span>Total Companies</span>

          <h2>{loading || error ? '—' : totalCompanies}</h2>

          <p>Registered organizations</p>

        </div>


        <div className="cm-stat-card">

          <div className="cm-stat-icon green">
            <CheckCircle2 size={23} />
          </div>

          <span>Active Companies</span>

          <h2>{loading || error ? '—' : activeCompanies}</h2>

          <p>Active fleet organizations</p>

        </div>


        <div className="cm-stat-card">

          <div className="cm-stat-icon red">
            <XCircle size={23} />
          </div>

          <span>Inactive Companies</span>

          <h2>{loading || error ? '—' : inactiveCompanies}</h2>

          <p>Inactive organizations</p>

        </div>


        <div className="cm-stat-card">

          <div className="cm-stat-icon blue">
            <Users size={23} />
          </div>

          <span>Company Administrators</span>

          <h2>
            {loading || !adminsAvailable ? '—' : admins.length}
          </h2>

          <p>Registered company administrators</p>

        </div>

      </div>


      {/* COMPANY TABLE */}

      <div className="cm-table-card">

        <div className="cm-table-header">

          <div>

            <h2>Registered Companies</h2>

            <p>
              View and manage organizations on the platform.
            </p>

          </div>

          <span className="cm-record-count">

            {loading || error
              ? '—'
              : `${filteredCompanies.length} companies`}

          </span>

        </div>


        {/* SEARCH AND FILTER */}

        <div className="cm-toolbar">

          <div className="cm-search">

            <Search size={18} />

            <input
              type="search"
              placeholder="Search by company name or ID..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              aria-label="Search companies"
            />

          </div>

          <select
            className="cm-status-filter"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value)
            }
            aria-label="Filter by company status"
          >

            <option value="all">All Status</option>

            <option value="active">Active</option>

            <option value="inactive">Inactive</option>

          </select>

        </div>


        {/* TABLE CONTENT */}

        <div className="cm-table-responsive">

          <table className="cm-table">

            <thead>

              <tr>

                <th>Company Name</th>
                <th>Company ID</th>
                <th>Administrators</th>
                <th>Created Date</th>
                <th>Status</th>
                <th>Actions</th>

              </tr>

            </thead>

            <tbody>

              {loading ? (

                <tr>

                  <td colSpan={6} className="cm-empty-state">

                    <RefreshCw
                      size={26}
                      className="cm-spinning"
                    />

                    <p>Loading companies...</p>

                  </td>

                </tr>

              ) : error ? (

                <tr>

                  <td colSpan={6} className="cm-empty-state">

                    <AlertCircle size={30} />

                    <h3>Unable to load companies</h3>

                    <p>Refresh the page to try again.</p>

                  </td>

                </tr>

              ) : filteredCompanies.length === 0 ? (

                <tr>

                  <td colSpan={6} className="cm-empty-state">

                    <Building2 size={34} />

                    <h3>No companies found</h3>

                    <p>
                      Try changing your search or register a company.
                    </p>

                  </td>

                </tr>

              ) : (

                filteredCompanies.map((company) => (

                  <tr key={company.documentId}>

                    <td>

                      <div className="cm-company-cell">

                        <div className="cm-company-icon">
                          <Building2 size={21} />
                        </div>

                        <div>

                          <strong>
                            {company.name || 'Unnamed company'}
                          </strong>

                          <span>Fleet Organization</span>

                        </div>

                      </div>

                    </td>


                    <td>

                      <span className="cm-company-id">

                        {company.documentId}

                      </span>

                    </td>


                    <td>

                      <div className="cm-admin-count">

                        <Users size={16} />

                        {adminsAvailable
                          ? getCompanyAdmins(company).length
                          : 'Unavailable'}

                      </div>

                    </td>


                    <td>

                      {formatDate(company.createdAt)}

                    </td>


                    <td>

                      <span
                        className={`cm-status-badge ${
                          company.active === true
                            ? 'active'
                            : company.active === false
                              ? 'inactive'
                              : 'unknown'
                        }`}
                      >

                        <span className="cm-status-dot" />

                        {company.active === true
                          ? 'Active'
                          : company.active === false
                            ? 'Inactive'
                            : 'Unknown'}

                      </span>

                    </td>


                    <td>

                      <div className="cm-row-actions">

                        <button
                          type="button"
                          className="cm-action-btn"
                          title="View company"
                          aria-label="View company"
                          onClick={() => openViewModal(company)}
                        >

                          <Eye size={18} />

                        </button>


                        <button
                          type="button"
                          className="cm-action-btn"
                          title="Edit company"
                          aria-label="Edit company"
                          onClick={() => openEditModal(company)}
                          disabled={saving}
                        >

                          <Pencil size={17} />

                        </button>


                        <button
                          type="button"
                          className={`cm-action-btn ${
                            company.active === true
                              ? 'deactivate'
                              : 'activate'
                          }`}
                          title={
                            company.active === true
                              ? 'Deactivate company'
                              : 'Activate company'
                          }
                          aria-label={
                            company.active === true
                              ? 'Deactivate company'
                              : 'Activate company'
                          }
                          onClick={() => openStatusModal(company)}
                          disabled={saving}
                        >

                          <Power size={18} />

                        </button>

                      </div>

                    </td>

                  </tr>

                ))

              )}

            </tbody>

          </table>

        </div>


        <div className="cm-table-footer">

          {loading || error
            ? 'Company records unavailable'
            : `Showing ${filteredCompanies.length} of ${companies.length} companies`}

        </div>

      </div>


      {/* ==========================================
          COMPANY MODALS
      ========================================== */}

      {modal && (

        <div className="cm-modal-backdrop">

          <div
            className="cm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cm-modal-title"
          >

            <div className="cm-modal-header">

              <h2 id="cm-modal-title">

                {modal === 'add' && 'Register New Company'}

                {modal === 'edit' && 'Edit Company'}

                {modal === 'view' && 'Company Details'}

                {modal === 'status' && (
                  selectedCompany?.active === true
                    ? 'Deactivate Company'
                    : 'Activate Company'
                )}

              </h2>

              <button
                type="button"
                className="cm-close-btn"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close dialog"
              >

                <X size={22} />

              </button>

            </div>


            {/* ADD AND EDIT COMPANY */}

            {(modal === 'add' || modal === 'edit') && (

              <form
                className="cm-form"
                onSubmit={handleSaveCompany}
              >

                <label htmlFor="cm-company-name">
                  Company Name
                </label>

                <input
                  id="cm-company-name"
                  type="text"
                  placeholder="Enter company name"
                  value={companyName}
                  onChange={(event) =>
                    setCompanyName(event.target.value)
                  }
                  disabled={saving}
                  required
                />


                {modal === 'edit' && (

                  <>

                    <label>Company ID</label>

                    <input
                      value={selectedCompany?.documentId || ''}
                      disabled
                    />

                  </>

                )}


                {modal === 'add' && (

                  <div className="cm-form-info">

                    A unique company ID and registration date
                    will be generated automatically.
                    New companies are active by default.

                  </div>

                )}


                {formError && (

                  <div className="cm-error-message" role="alert">

                    {formError}

                  </div>

                )}


                <div className="cm-modal-actions">

                  <button
                    type="button"
                    className="cm-secondary-btn"
                    onClick={closeModal}
                    disabled={saving}
                  >

                    Cancel

                  </button>

                  <button
                    type="submit"
                    className="cm-primary-btn"
                    disabled={saving}
                  >

                    {saving
                      ? 'Saving...'
                      : modal === 'add'
                        ? 'Register Company'
                        : 'Save Changes'}

                  </button>

                </div>

              </form>

            )}


            {/* VIEW COMPANY DETAILS */}

            {modal === 'view' && selectedCompany && (

              <div className="cm-company-details">

                <div className="cm-detail-brand">

                  <div className="cm-detail-icon">

                    <Building2 size={34} />

                  </div>

                  <h3>{selectedCompany.name}</h3>

                  <span>{selectedCompany.documentId}</span>

                </div>


                <div className="cm-detail-grid">

                  <div>

                    <label>Company Status</label>

                    <strong>

                      {selectedCompany.active === true
                        ? 'Active'
                        : selectedCompany.active === false
                          ? 'Inactive'
                          : 'Unknown'}

                    </strong>

                  </div>


                  <div>

                    <label>Registration Date</label>

                    <strong>

                      <CalendarDays size={15} />

                      {formatDate(selectedCompany.createdAt)}

                    </strong>

                  </div>


                  <div>

                    <label>Assigned Administrators</label>

                    <strong>

                      {adminsAvailable
                        ? getCompanyAdmins(selectedCompany).length
                        : 'Unavailable'}

                    </strong>

                  </div>

                </div>


                <div className="cm-assigned-admins">

                  <h3>Company Administrators</h3>

                  {!adminsAvailable ? (

                    <p>Administrator records are unavailable.</p>

                  ) : getCompanyAdmins(selectedCompany).length === 0 ? (

                    <p>No administrators assigned.</p>

                  ) : (

                    getCompanyAdmins(selectedCompany).map((admin) => (

                      <div
                        className="cm-admin-item"
                        key={admin.documentId}
                      >

                        <div className="cm-company-icon">

                          <Users size={19} />

                        </div>

                        <div>

                          <strong>
                            {admin.name || 'Company Administrator'}
                          </strong>

                          <span>{admin.email || 'No email available'}</span>

                        </div>

                      </div>

                    ))

                  )}

                </div>


                <div className="cm-modal-actions">

                  <button
                    type="button"
                    className="cm-secondary-btn"
                    onClick={closeModal}
                  >

                    Close

                  </button>

                  <button
                    type="button"
                    className="cm-primary-btn"
                    onClick={() => openEditModal(selectedCompany)}
                  >

                    <Pencil size={16} />

                    Edit Company

                  </button>

                </div>

              </div>

            )}


            {/* ACTIVATE / DEACTIVATE CONFIRMATION */}

            {modal === 'status' && selectedCompany && (

              <div className="cm-confirm-content">

                <div className="cm-confirm-icon">

                  <Power size={30} />

                </div>

                <p>

                  Are you sure you want to{' '}

                  {selectedCompany.active === true
                    ? 'deactivate'
                    : 'activate'}{' '}

                  <strong>{selectedCompany.name}</strong>?

                </p>

                <div className="cm-form-info">

                  This changes only the company status.
                  No administrator accounts, drivers, vehicles
                  or incident records will be deleted.

                </div>

                {selectedCompany.active === true && (

                  <div className="cm-form-info">

                    Marking a company inactive does not currently
                    revoke administrator login access.

                  </div>

                )}

                {formError && (

                  <div className="cm-error-message" role="alert">

                    {formError}

                  </div>

                )}

                <div className="cm-modal-actions">

                  <button
                    type="button"
                    className="cm-secondary-btn"
                    onClick={closeModal}
                    disabled={saving}
                  >

                    Cancel

                  </button>

                  <button
                    type="button"
                    className={
                      selectedCompany.active === true
                        ? 'cm-danger-btn'
                        : 'cm-primary-btn'
                    }
                    onClick={handleStatusChange}
                    disabled={saving}
                  >

                    {saving
                      ? 'Updating...'
                      : selectedCompany.active === true
                        ? 'Deactivate Company'
                        : 'Activate Company'}

                  </button>

                </div>

              </div>

            )}

          </div>

        </div>

      )}

    </div>

  );

}
