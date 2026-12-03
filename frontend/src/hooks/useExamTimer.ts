import { useState, useEffect, useRef } from 'react';

interface UseExamTimerProps {
  initialMinutes: number;
  startTimeIso: string;
  serverTimeIso?: string;
  onTimeUp: () => void;
}

export const useExamTimer = ({ initialMinutes, startTimeIso, serverTimeIso, onTimeUp }: UseExamTimerProps) => {
  const totalSeconds = initialMinutes * 60;
  const serverOffsetRef = useRef<number>(0);

  useEffect(() => {
    if (serverTimeIso) {
      const serverMs = new Date(serverTimeIso).getTime();
      if (!Number.isNaN(serverMs)) {
        serverOffsetRef.current = serverMs - Date.now();
      }
    }
  }, [serverTimeIso]);

  const calculateRemainingSeconds = (): number => {
    if (!startTimeIso) return totalSeconds;
    const startMs = new Date(startTimeIso).getTime();
    const nowMs = Date.now() + serverOffsetRef.current;
    const elapsedSeconds = Math.floor((nowMs - startMs) / 1000);
    const remaining = totalSeconds - elapsedSeconds;
    return remaining > 0 ? remaining : 0;
  };

  const [remainingSeconds, setRemainingSeconds] = useState<number>(calculateRemainingSeconds);
  const onTimeUpRef = useRef(onTimeUp);
  onTimeUpRef.current = onTimeUp;
  const hasTriggeredTimeUpRef = useRef<boolean>(false);

  useEffect(() => {
    hasTriggeredTimeUpRef.current = false;
    setRemainingSeconds(calculateRemainingSeconds());

    const timer = setInterval(() => {
      const remaining = calculateRemainingSeconds();
      setRemainingSeconds(remaining);

      if (remaining <= 0 && !hasTriggeredTimeUpRef.current) {
        hasTriggeredTimeUpRef.current = true;
        clearInterval(timer);
        onTimeUpRef.current();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [initialMinutes, startTimeIso, serverTimeIso]);

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;

  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const isUrgent = remainingSeconds <= 300 && remainingSeconds > 0; // Under 5 mins

  return {
    remainingSeconds,
    formattedTime,
    isUrgent,
    minutes,
    seconds,
  };
};
