'use client';
import { useEffect } from 'react';
import saAuthConfigs from '../auth/featureConfig/saAuthConfigs';
import { applyCompanyTheme, BRAND_EVENT, readCompanyTheme } from './companyTheme';

// Keeps the signed-in business's colours applied while the page lives. App name and logo never change.
export function useBrandColours() {
  useEffect(() => {
    const apply = () => applyCompanyTheme(readCompanyTheme(saAuthConfigs.sessionPrefix));
    apply();
    // React can rebuild <html> and drop the colours: put them back when its style changes
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    window.addEventListener(BRAND_EVENT, apply);
    window.addEventListener('storage', apply);
    return () => { observer.disconnect(); window.removeEventListener(BRAND_EVENT, apply); window.removeEventListener('storage', apply); };
  }, []);
}
