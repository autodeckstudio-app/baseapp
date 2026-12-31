import { BRAND_ENQUIRIES as baselineEnquiries, type BrandEnquiry } from '@autodeck/core';
export type { BrandEnquiry };
/** Owner Products plus source-qualified manufacturer ranges checked 3 Nov 2026. Not stock or active bookable services. No costs/terms copied. */
export let BRAND_ENQUIRIES=baselineEnquiries;

export function setPublishedBrandEnquiries(references:BrandEnquiry[]|undefined){BRAND_ENQUIRIES=references??baselineEnquiries;}
