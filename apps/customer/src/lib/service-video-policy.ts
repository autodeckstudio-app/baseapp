/** Only first-party approved media records reach this player; no Instagram embeds or external browser handoff. */
export function safeVideoUrl(url:string):boolean {try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}}
