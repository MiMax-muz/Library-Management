import {currentUser} from '../shared/session.js';
import {request} from '../shared/api.js';
import {paymentView} from './payment.js?v=fine-details-1';

export async function mount({container,signal}){
 if(currentUser()?.vai_tro!=='user'){
  const staff=await import('../admin/fines/preview.js?v=fine-details-1');
  return staff.mount({container,signal});
 }
 const fines=await request('/fines',{signal});
 if(signal.aborted)return;
 container.replaceChildren();
 paymentView(container,fines.data);
}
