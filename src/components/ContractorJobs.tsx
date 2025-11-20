// src/pages/Management/components/ContractorJobs.tsx
import React from 'react';
import { MasterBooking } from '../../../types';

interface ContractorJobsProps {
  bookings: MasterBooking[];
}

const ContractorJobs: React.FC<ContractorJobsProps> = ({ bookings }) => {
  // Filter jobs by status
  const completedJobs = bookings.filter(
    (booking) => booking['Completed'] === 'x'
  );
  
  // Pending: Not completed, no status set
  const pendingJobs = bookings.filter(
    (booking) => !booking['Completed'] && !booking['Status']
  );
  
  // Not Done: Has a status (e.g. 'next_time', 'cancelled') but not completed
  const notDoneJobs = bookings.filter(
    (booking) => !!booking['Status'] && booking['Completed'] !== 'x'
  );

  const getPaymentBadgeColor = (method: string) => {
    if (!method) return 'bg-gray-700 text-gray-200';
    const lowerMethod = method.toLowerCase();

    if (lowerMethod.includes('cash')) return 'bg-cps-red text-white';
    if (lowerMethod.includes('cheque')) return 'bg-cps-yellow text-yellow-900';
    if (lowerMethod.includes('credit')) return 'bg-purple-900 text-purple-100';
    if (lowerMethod.includes('transfer')) return 'bg-purple-700 text-purple-100';
    if (lowerMethod.includes('pp') || lowerMethod.includes('prepaid')) return 'bg-green-900 text-green-100';
    if (lowerMethod.includes('billed')) return 'bg-green-700 text-green-100';

    return 'bg-gray-700 text-gray-200';
  };

  const getStatusBadgeColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'next_time': return 'bg-cps-yellow text-yellow-900';
      case 'cancelled':
      case 'ref/dnb': return 'bg-cps-red text-white';
      case 'redo': return 'bg-blue-900 text-blue-100';
      case 'pending': return 'bg-gray-700 text-gray-200';
      default: return 'bg-gray-700 text-gray-200';
    }
  };

  const getStatusBadgeText = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'next_time': return '2ND RUN';
      case 'cancelled': return 'CANC';
      case 'ref/dnb': return 'REF/DNB';
      case 'redo': return 'REDO';
      case 'pending': return 'PENDING';
      default: return status?.toUpperCase().substring(0, 7) || 'N/A';
    }
  };

  const renderJobCard = (job: MasterBooking, showPayment: boolean = true) => {
    const isPrebooked = job.isPrebooked;
    let paymentMethod = job['Prepaid'] === 'x' ? 'PP' : (job['Payment Method'] || '').toUpperCase();

    if (paymentMethod) {
      if (paymentMethod.includes('CREDIT')) paymentMethod = 'CCD';
      else if (paymentMethod.includes('TRANSFER')) paymentMethod = 'ETF';
      else if (paymentMethod.includes('CHEQUE')) paymentMethod = 'CHQ';
      else if (paymentMethod.includes('CASH')) paymentMethod = 'CSH';
      else if (paymentMethod.includes('BILLED')) paymentMethod = 'BILL';
    }

    const badgeColor = showPayment
      ? getPaymentBadgeColor(paymentMethod)
      : getStatusBadgeColor(job['Status'] || '');

    const badgeText = showPayment
      ? paymentMethod || 'N/A'
      : getStatusBadgeText(job['Status'] || '');

    return (
      <div
        key={job['Booking ID']}
        className={`rounded-md p-2 flex items-center justify-between border ${
          isPrebooked ? 'border-cps-blue' : 'border-cps-yellow'
        } bg-gray-700/30`}
      >
        <div className="flex items-center gap-2 text-sm">
          {job['Route Number'] && (
            <span className="text-cps-blue">{job['Route Number']}</span>
          )}
          <span className="text-gray-300 truncate" title={job['Full Address']}>
            {job['Full Address']}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-200">
            ${parseFloat(job['Price'] || '59.99').toFixed(2)}
          </span>
          <span className={`text-[10px] w-10 text-center px-1 py-0.5 rounded-full font-medium leading-none ${badgeColor}`}>
            {badgeText}
          </span>
        </div>
      </div>
    );
  };

  if (!completedJobs.length && !pendingJobs.length && !notDoneJobs.length) {
    return <div className="text-gray-500 text-xs mt-2 px-2 italic">No jobs assigned</div>;
  }

  return (
    <div className="mt-4 space-y-4 px-3 pb-2">
      {pendingJobs.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-medium text-gray-400 px-2">Pending</h4>
          {pendingJobs.map((job) => renderJobCard(job, false))}
        </div>
      )}

      {notDoneJobs.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-medium text-gray-400 px-2">Not Done</h4>
          {notDoneJobs.map((job) => renderJobCard(job, false))}
        </div>
      )}

      {completedJobs.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-medium text-gray-400 px-2">Completed</h4>
          {completedJobs.map((job) => renderJobCard(job, true))}
        </div>
      )}
    </div>
  );
};

export default ContractorJobs;