import styles from './LoadingScreen.module.css';

interface LoadingScreenProps {
  animation: React.ReactNode;
  text?: string;
}

export function LoadingScreen({ animation, text }: LoadingScreenProps) {
  return (
    <div className={styles.wrapper}>
      {animation}
      {text && <p className={styles.text}>{text}</p>}
    </div>
  );
}
