import React from 'react'

export interface AutoGrowTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  variant?: 'compact' | 'mobile'
}

export const AutoGrowTextarea: React.FC<AutoGrowTextareaProps> = ({
  variant = 'mobile',
  value,
  className = '',
  ...rest
}) => {
  const replicatedValue = String(value ?? '')

  return (
    <div
      className={`auto-grow-textarea auto-grow-textarea--${variant}`}
      data-replicated-value={replicatedValue}
    >
      <textarea
        value={value}
        className={`border ${className}`}
        {...rest}
      />
    </div>
  )
}
