import { formatNumber } from '../utils/number';

interface Props {
  value: number;
  className?: string;
  title?: string;
}

export default function NumberDisplay({ value, className = '', title }: Props) {
  return (
    <span className={`tabular-nums ${className}`} title={title}>
      {formatNumber(value)}
    </span>
  );
}
