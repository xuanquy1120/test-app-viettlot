import React from 'react';
import { Tooltip } from 'antd';

export default function LotteryBall({
  number,
  variant = 'crimson', // 'crimson' | 'gold' | 'blue' | 'purple' | 'cyan' | 'unselected'
  size = 38,
  isBonus = false,
  isMatched = false,
  selectable = false,
  onClick,
  tooltip,
}) {
  const finalVariant = isBonus ? 'gold' : variant;
  const is3Digit = String(number).length === 3;
  const computedHeight = Math.max(28, size);
  const computedWidth = is3Digit ? Math.round(computedHeight * 1.38) : computedHeight;

  const ballEl = (
    <div
      onClick={onClick}
      className={[
        'lottery-ball',
        `lottery-ball-${finalVariant}`,
        isMatched ? 'lottery-ball-matched' : '',
        selectable ? 'lottery-ball-selectable' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        width: computedWidth,
        height: computedHeight,
        fontSize: Math.max(12, Math.round(computedHeight * 0.39)),
        borderRadius: is3Digit ? 8 : '50%',
      }}
    >
      {number}
    </div>
  );

  if (tooltip) {
    return <Tooltip title={tooltip}>{ballEl}</Tooltip>;
  }

  return ballEl;
}
