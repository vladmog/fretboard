const response=await fetch(new URL('../../data/interval-counting.json',import.meta.url));
if(!response.ok)throw new Error('Unable to load interval names');
export default await response.json();
