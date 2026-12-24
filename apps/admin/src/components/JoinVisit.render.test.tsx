import {it,expect,vi,beforeEach} from 'vitest';import {create,act} from 'react-test-renderer';import {createElement as h} from 'react';
const api=vi.hoisted(()=>({options:vi.fn(),join:vi.fn()}));vi.mock('../lib/visit-service',()=>({getVisitJoinOptions:(...a:any[])=>api.options(...a),joinVisit:(...a:any[])=>api.join(...a)}));
vi.mock('../lib/auth-context',()=>({useAdminAuth:()=>({user:{uid:'staff'},claims:{role:'admin',tenantId:'t',studioId:'s'},loading:false})}));
import {JoinVisit} from './JoinVisit';
const job:any={id:'wash',tenantId:'t',studioId:'s',status:'IN_PROGRESS',visitId:'visit',updatedAt:'same'};
beforeEach(()=>{api.options.mockReset();api.join.mockReset();api.join.mockResolvedValue({visitId:'visit'});api.options.mockResolvedValue({jobId:'wash',expectedUpdatedAt:'same',existingVisit:{visitId:'visit',expectedRevision:4},members:[{jobId:'wash',expectedUpdatedAt:'same',service:'Wash'},{jobId:'ceramic',expectedUpdatedAt:'other',service:'Ceramic'}],options:[{jobId:'lamp',expectedUpdatedAt:'new',service:'Lamp',status:'Not started',scheduledDate:'2026-11-14'}],bounded:false})});
it('existing visit addition includes every current member and explicit new selection, never a guessed join',async()=>{
 let tree:any;await act(async()=>{tree=create(h(JoinVisit,{job}))});const button=(label:string)=>tree.root.findAllByType('button').find((n:any)=>n.children.includes(label));
 await act(async()=>button('Join with another job').props.onClick());expect(api.join).not.toHaveBeenCalled();expect(JSON.stringify(tree.toJSON())).toContain('In this visit');
 await act(async()=>tree.root.findByType('input').props.onChange());
 await act(async()=>button('Join them').props.onClick());expect(api.join).toHaveBeenCalledWith({operationId:expect.any(String),confirmed:true,existingVisit:{visitId:'visit',expectedRevision:4},members:[{jobId:'wash',expectedUpdatedAt:'same'},{jobId:'ceramic',expectedUpdatedAt:'other'},{jobId:'lamp',expectedUpdatedAt:'new'}]});await act(async()=>tree.unmount());
});
it('a stale options response cannot open choices on another car or mutate either visit',async()=>{let resolve:any;api.options.mockImplementationOnce(()=>new Promise(r=>resolve=r));let tree:any;await act(async()=>{tree=create(h(JoinVisit,{job}))});const button=(label:string)=>tree.root.findAllByType('button').find((n:any)=>n.children.includes(label));
 let loading:any;await act(async()=>{loading=button('Join with another job').props.onClick()});await act(async()=>tree.update(h(JoinVisit,{job:{...job,id:'other',vehicleId:'another',visitId:'visit2'}})));await act(async()=>{resolve({jobId:'wash',options:[],bounded:false});await loading});expect(JSON.stringify(tree.toJSON())).not.toContain('In this visit');expect(api.join).not.toHaveBeenCalled();await act(async()=>tree.unmount());
});
