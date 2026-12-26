import { useEffect } from "react";
import { useLocation } from "wouter";

export default function Applications() {
  const [, setLocation] = useLocation();
  useEffect(() => {
    setLocation(`/${window.location.search}#applications`, { replace: true });
  }, [setLocation]);
  return null;
}
