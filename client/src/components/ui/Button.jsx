export function Button({ className = '', type = 'button', variant = 'primary', ...props }) {
  const style = ['primary', 'secondary', 'text-button'].includes(variant) ? variant : 'primary';
  return <button className={`button ${style} ${className}`} type={type} {...props} />;
}
