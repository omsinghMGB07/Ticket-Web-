import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, RefreshCw, Shield, User } from 'lucide-react';
import { getApiErrorMessage } from '../api/axiosClient';
import { ErrorAlert, LoadingState } from '../components/common/FeedbackStates';
import { useAuth } from '../context/AuthContext';

export default function ProfilePage() {
  const { user, isAdmin, refreshUser } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function syncProfile() {
      setRefreshing(true);
      try {
        await refreshUser();
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, 'Unable to refresh profile.'));
      } finally {
        if (active) setRefreshing(false);
      }
    }
    syncProfile();
    return () => {
      active = false;
    };
  }, [refreshUser]);

  if (!user && refreshing) {
    return <LoadingState message="Loading profile..." />;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Profile</h1>
          <p className="page-subtitle">Your authenticated account details and workspace role.</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={refreshing}
          onClick={async () => {
            setError('');
            setRefreshing(true);
            try {
              await refreshUser();
            } catch (err) {
              setError(getApiErrorMessage(err, 'Failed to refresh profile.'));
            } finally {
              setRefreshing(false);
            }
          }}
        >
          <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
          <span>{refreshing ? 'Syncing...' : 'Refresh Profile'}</span>
        </button>
      </div>

      <ErrorAlert message={error} />

      <div className="card" style={{ maxWidth: 640 }}>
        <div className="card-header">
          <h2 className="card-title">Account Information</h2>
          <span className="badge badge-role" style={{ textTransform: 'capitalize' }}>
            {user?.role}
          </span>
        </div>

        <dl style={{ margin: 0, display: 'grid', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <User size={18} className="muted-subtext" />
            <div>
              <dt className="muted-subtext">Full Name</dt>
              <dd style={{ margin: '2px 0 0', fontWeight: 600 }}>{user?.name}</dd>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Mail size={18} className="muted-subtext" />
            <div>
              <dt className="muted-subtext">Email Address</dt>
              <dd style={{ margin: '2px 0 0', fontWeight: 500 }}>{user?.email}</dd>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Shield size={18} className="muted-subtext" />
            <div>
              <dt className="muted-subtext">Account ID</dt>
              <dd style={{ margin: '2px 0 0', fontFamily: 'monospace', fontSize: '0.88rem' }}>
                {user?.id}
              </dd>
            </div>
          </div>
        </dl>

        <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid var(--border-subtle)' }}>
          <Link
            to={isAdmin ? '/admin/dashboard' : '/dashboard'}
            className="btn btn-primary btn-sm"
          >
            Go to {isAdmin ? 'Admin Dashboard' : 'My Dashboard'}
          </Link>
        </div>
      </div>
    </div>
  );
}
