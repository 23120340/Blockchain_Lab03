export default function GlassCard({ className = "", children, as: Tag = "div", ...rest }) {
  return (
    <Tag className={`glass rounded-3xl ${className}`} {...rest}>
      {children}
    </Tag>
  );
}
