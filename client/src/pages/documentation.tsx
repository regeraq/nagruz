import { useEffect } from "react";
import { useLocation } from "wouter";

export default function Documentation() {
  const [, setLocation] = useLocation();
  useEffect(() => {
    setLocation(`/${window.location.search}#documentation`, { replace: true });
  }, [setLocation]);
  return null;
}
