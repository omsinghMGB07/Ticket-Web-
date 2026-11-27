import { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { getApiErrorMessage } from '../../api/axiosClient';
import { addTicketComment, fetchTicketComments } from '../../api/ticketApi';
import { formatDateTime } from '../../utils/formatters';
import { EmptyState, ErrorAlert, LoadingState } from '../common/FeedbackStates';

export default function CommentSection({ ticketId, onCommentAdded }) {
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const loadComments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchTicketComments(ticketId);
      setComments(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load comments.'));
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) {
      setSubmitError('Please enter a comment before submitting.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const created = await addTicketComment(ticketId, trimmed);
      setComments((prev) => [...prev, created]);
      setBody('');
      if (onCommentAdded) onCommentAdded(created);
    } catch (err) {
      setSubmitError(getApiErrorMessage(err, 'Unable to post your comment.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card" aria-label="Comments">
      <div className="card-header">
        <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <MessageSquare size={18} />
          <span>Comments ({comments.length})</span>
        </h2>
      </div>

      {loading ? (
        <LoadingState message="Loading conversation..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadComments} />
      ) : comments.length === 0 ? (
        <EmptyState
          title="No comments yet"
          description="Start the conversation by adding an update or question below."
        />
      ) : (
        <div className="comment-list" style={{ marginBottom: 20 }}>
          {comments.map((comment) => (
            <article key={comment._id} className="comment-item">
              <div className="comment-meta">
                <div className="comment-author">
                  <span>{comment.author?.name || 'User'}</span>
                  {comment.author?.role === 'admin' && (
                    <span className="badge badge-role">Support Admin</span>
                  )}
                </div>
                <time className="muted-subtext" dateTime={comment.createdAt}>
                  {formatDateTime(comment.createdAt)}
                </time>
              </div>
              <p className="comment-body">{comment.body}</p>
            </article>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="form-stack" style={{ marginTop: 16 }}>
        {submitError && <ErrorAlert message={submitError} />}
        <div className="form-field">
          <label htmlFor="comment-body" className="form-label">
            Add a reply
          </label>
          <textarea
            id="comment-body"
            className="textarea"
            rows={3}
            style={{ minHeight: 88 }}
            placeholder="Write a message..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={5000}
            disabled={submitting}
          />
        </div>
        <div>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <Send size={15} />
            <span>{submitting ? 'Posting...' : 'Post Comment'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
