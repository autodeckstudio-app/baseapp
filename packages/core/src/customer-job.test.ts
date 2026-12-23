import type { ServiceJob } from "./index";
import{it,expect}from'vitest';import{customerJob}from'./customer-job';
it('deep customer allowlist drops private notes and injected metadata while keeping service facts',()=>{const j={visitId:'explicit-visit',id:'j',tenantId:'t',studioId:'s',bookingId:'b',customerId:'c',vehicleId:'v',serviceId:'svc',bayId:'bay',assignedEmployeeId:'private-staff',status:'IN_PROGRESS',statusHistory:[{status:'IN_PROGRESS',changedAt:'today',changedBy:'private-user',notes:'private history'}],scheduledAt:'today',scheduledDate:'today',estimatedEndAt:'later',estimatedEndDate:'today',estimatedDurationMinutes:60,studioNotes:'private studio',additionalWorkDelta:0,priceBreakdown:{vehicleCategory:'suv',basePrice:100,scopeAdjustment:0,addOns:[],subtotal:100,membershipDiscount:null,membershipDiscountPercent:null,pickupFee:0,dropFee:0,taxRatePercent:0,taxDescription:'No tax',tax:0,total:100,currency:'INR',privateSource:'private costs'},totalAmount:100,paymentStatus:'unpaid',isWalkIn:false,createdAt:'today',updatedAt:'today',sealedAt:null,offlineSettlement:{appliedPaise:30,officeReturnDuePaise:5,receiptCount:1,privateNote:'private'},internalNotes:'private'};const result=customerJob(j as unknown as ServiceJob);expect(JSON.stringify(result)).not.toContain('private');expect(result.visitId).toBe('explicit-visit');expect(result.totalAmount).toBe(100);expect(result.offlineSettlement).toEqual({appliedPaise:30,officeReturnDuePaise:5,receiptCount:1});expect(result.studioNotes).toBeNull()});

it("the customer gets the arrival note and both visit photos, without who saved them", () => {
  const base = { id: "j", statusHistory: [], priceBreakdown: { addOns: [] } } as unknown as ServiceJob;
  const arrival = { at: "2026-12-23T10:00:00.000Z", odometer: 41230, damage: "Scratch on the left door", photo: "jobs/t/j/a.jpg" };
  const readyPhoto = { at: "2026-12-23T12:00:00.000Z", path: "jobs/t/j/b.jpg" };
  const seen = customerJob({ ...base, arrival: { ...arrival, by: "staff-1" } as ServiceJob["arrival"], readyPhoto: { ...readyPhoto, by: "staff-1" } as ServiceJob["readyPhoto"] } as ServiceJob);
  expect(seen.arrival).toEqual(arrival);
  expect(seen.readyPhoto).toEqual(readyPhoto);
  expect(customerJob(base)).not.toHaveProperty("arrival");
});
