import { Children, isValidElement, type ReactNode } from "react";
import { useSiteContent } from "@/hooks/useSiteContent";

export function HomeSections({ children }: { children: ReactNode }) {
  const { sectionOrder } = useSiteContent();
  const sections = Children.toArray(children);
  return <>{sectionOrder.map(id => sections.find(child =>
    isValidElement<{ id?: string }>(child) && child.props.id === id
  ))}</>;
}
