import {it,expect}from'vitest';import{safeVideoUrl}from'./service-video-policy';
it('only plays video from a safe https address',()=>{expect(safeVideoUrl('https://firebasestorage.googleapis.com/v0/b/example/o/video?token=x')).toBe(true);for(const url of ['http://example.com/v.mp4','javascript:alert(1)','https://user:secret@example.com/v','file:///video'])expect(safeVideoUrl(url)).toBe(false);});
