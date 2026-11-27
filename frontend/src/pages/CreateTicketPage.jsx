import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Send } from 'lucide-react';
import { getApiErrorMessage } from '../api/axiosClient';
import { createTicket } from '../api/ticketApi';
import { ErrorAlert } from '../components/common/FeedbackStates';
import { CATEGORY_OPTIONS, formatLabel } from '../utils/formatters';

export default function CreateTicketPage() {
  const navigate = useNavigate();
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('general');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (subject.trim().length < 3) {
      setError('Subject must be at least 3 characters long.');
      return;
    }
    if (description.trim().length < 5) {
      setError('Description must be at least 5 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createTicket({
        subject: subject.trim(),
        category,
        description: description.trim()
      });
      navigate(`/tickets/${created._id}`, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not create ticket.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Create Support Ticket</h1>
          <p className="page-subtitle">Describe your issue clearly so our support team can resolve it quickly.</p>
        </div>
        <Link to="/tickets" className="btn btn-secondary">
          <ArrowLeft size={16} />
          <span>Back to My Tickets</span>
        </Link>
      </div>

      <div className="card" style={{ maxWidth: 740 }}>
        <ErrorAlert message={error} />

        <form onSubmit={handleSubmit} className="form-stack">
          <div className="form-field">
            <label htmlFor="ticket-subject" className="form-label">Subject</label>
            <input
              id="ticket-subject"
              type="text"
              className="input"
              placeholder="Short summary of the problem"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={160}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="ticket-category" className="form-label">Category</label>
            <select
              id="ticket-category"
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {CATEGORY_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {formatLabel(item)}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="ticket-description" className="form-label">Description</label>
            <textarea
              id="ticket-description"
              className="textarea"
              rows={6}
              placeholder="Include steps to reproduce, expected behavior, and any relevant details..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={10000}
              required
            />
          </div>

          <div style={{ display: 'flex', gap: 12 }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Send size={16} />
              <span>{submitting ? 'Submitting...' : 'Submit Ticket'}</span>
            </button>
            <Link to="/tickets" className="btn btn-secondary">
              Cancel
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
