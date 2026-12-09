export function intervalCycle(root,step){
 if(!Number.isInteger(root)||root<0||root>11||!Number.isInteger(step)||step<1||step>11)throw new RangeError('Invalid interval cycle');
 const result=[];let note=root;
 do{note=(note+step)%12;result.push(note);}while(note!==root);
 return result;
}
