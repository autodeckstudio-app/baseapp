import terms from './product-manufacturer-warranty.json';
/** Maker-stated product terms, not an assertion that AutoDeck installation qualifies. */
export function manufacturerWarranty(name:string){return (terms as Record<string,{duration:string;terms:string;sourceUrl:string}>)[name];}

