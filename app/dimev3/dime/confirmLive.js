// Yes / No card on top of the current popup. Dismissing it without choosing does nothing.
import { MosyAlertCard } from '../../MosyUtils/ActionModals';

export const confirmLive = (message) => new Promise((resolve) => {
  MosyAlertCard({
    icon: 'exclamation-triangle',
    message,
    yesLabel: 'Yes, proceed',
    noLabel: 'Cancel',
    yesColor: 'danger',
    onYes: () => resolve(true),
    onNo: () => resolve(false),
  });
});
