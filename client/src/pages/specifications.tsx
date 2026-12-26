import { useEffect } from "react";
import { useLocation } from "wouter";

export default function Specifications() {
  const [, setLocation] = useLocation();
  useEffect(() => {
    setLocation(`/${window.location.search}#specifications`, { replace: true });
  }, [setLocation]);
  return null;
}
