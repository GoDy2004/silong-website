export default function Badge({ status }) {
  const map = {
    pending:  'badge-pending',
    approved: 'badge-approved',
    rejected: 'badge-rejected',
    active:   'badge-active',
    inactive: 'badge-inactive',
    allocated:'badge-approved',
    planted:  'badge-approved',
  }
  return (
    <span className={map[status] || 'badge-pending'}>
      {status?.charAt(0).toUpperCase() + status?.slice(1)}
    </span>
  )
}
