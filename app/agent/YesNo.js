import s from './agent.module.css';

// the two yes/no questions on an application: [form key, label]
export const CHECKS = [['nextOfKin', 'Next of kin provided?'], ['mpesaStatement', 'M-Pesa statement provided?']];

export default function YesNo({ label, value, onChange }) {
  return (
    <div className={s.field}>{label}
      <div className={s.split}>
        {['Yes', 'No'].map((option) => (
          <button key={option} type="button" aria-pressed={value === option} className={value === option ? s.toggleOn : s.toggle} onClick={() => onChange(option)}>
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}
