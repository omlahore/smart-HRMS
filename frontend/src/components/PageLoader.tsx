import LoadingSpinner from './LoadingSpinner';

// Lightweight loading component for code splitting
export default function PageLoader() {
  return <LoadingSpinner size="md" text="Loading..." fullScreen />;
}

