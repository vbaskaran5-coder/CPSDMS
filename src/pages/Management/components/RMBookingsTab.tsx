// src/pages/Management/components/RMBookingsTab.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { Loader, X } from 'lucide-react';
import {
  getStorageItem,
  setStorageItem,
  STORAGE_KEYS,
  getSeasonConfigById,
} from '../../../lib/localStorage';
import { MasterBooking, Worker, ConsoleProfile } from '../../../types';
import { ensureEastTerritoryStructureFetched } from '../../../lib/dataSyncService';

interface RMBookingsTabProps {
  managerName: string;
  consoleProfileId: number;
}

const RMBookingsTab: React.FC<RMBookingsTabProps> = ({ managerName, consoleProfileId }) => {
  const [bookings, setBookings] = useState<MasterBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<MasterBooking | null>(null);
  const [availableWorkers, setAvailableWorkers] = useState<Worker[]>([]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // 1. Load Profile & Active Season
      const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
      const profile = profiles.find(p => p.id === consoleProfileId);
      if (!profile || !profile.activeSeasonHardcodedId) throw new Error('Active season not configured.');
      
      const hcSeason = getSeasonConfigById(profile.activeSeasonHardcodedId);
      if (!hcSeason || !hcSeason.storageKey) throw new Error('Invalid season config.');

      // 2. Load Bookings
      const actualStorageKey = STORAGE_KEYS[hcSeason.storageKey];
      const allBookings: MasterBooking[] = getStorageItem(actualStorageKey, []);

      // 3. Determine Assigned Maps/Routes for this RM
      const mapAssignments = getStorageItem(STORAGE_KEYS.MAP_ASSIGNMENTS, {});
      const managerAssignedKeys = new Set<string>();
      Object.entries(mapAssignments).forEach(([key, assignment]) => {
        if (!assignment || typeof assignment !== 'object') return;
        const manager = assignment as { manager?: { name?: string } };
        if (manager.manager?.name?.toLowerCase() === managerName.toLowerCase()) {
          managerAssignedKeys.add(key);
        }
      });

      // 4. Expand to full route list
      const structure = await ensureEastTerritoryStructureFetched();
      const finalAssignedRoutes = new Set<string>();
      managerAssignedKeys.forEach((key) => {
        const groupName = Object.keys(structure).find((g) => structure[g][key]);
        if (groupName) {
          (structure[groupName][key] || []).forEach((route) => finalAssignedRoutes.add(route));
        } else {
          finalAssignedRoutes.add(key);
        }
      });

      // 5. Load Workers (for assignment dropdown)
      const allWorkers = getStorageItem<Worker[]>(STORAGE_KEYS.CONSOLE_WORKERS, []);
      setAvailableWorkers(allWorkers.filter(w => w.routeManager?.name?.toLowerCase() === managerName.toLowerCase()));

      // 6. Filter & Sort Bookings
      const filtered = allBookings.filter(b => 
        b['Route Number'] && finalAssignedRoutes.has(b['Route Number']) && b.isPrebooked
      );

      filtered.sort((a, b) => {
        const rComp = (a['Route Number'] || '').localeCompare(b['Route Number'] || '');
        if (rComp !== 0) return rComp;
        if (a['Completed'] === 'x' && b['Completed'] !== 'x') return 1;
        if (a['Completed'] !== 'x' && b['Completed'] === 'x') return -1;
        return (a['Full Address'] || '').localeCompare(b['Full Address'] || '', undefined, { numeric: true });
      });

      setBookings(filtered);

    } catch (err) {
      console.error('Error loading bookings:', err);
      setError(err instanceof Error ? err.message : 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, [managerName, consoleProfileId]);

  useEffect(() => {
    loadData();
    const handleUpdate = (e: any) => { if (e.detail?.key) loadData(); };
    window.addEventListener('storageUpdated', handleUpdate);
    return () => window.removeEventListener('storageUpdated', handleUpdate);
  }, [loadData]);

  const getContractorInitials = (booking: MasterBooking): string => {
    if (!booking['Contractor Number']) return '';
    const worker = availableWorkers.find(w => w.contractorId === booking['Contractor Number']);
    if (worker) return `${worker.firstName[0] || ''}${worker.lastName[0] || ''}`;
    return '?';
  };

  const handleAssignContractor = (workerId: string) => {
    if (!selectedBooking) return;
    try {
      const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
      const profile = profiles.find(p => p.id === consoleProfileId);
      const hcSeason = getSeasonConfigById(profile?.activeSeasonHardcodedId);
      
      if (hcSeason?.storageKey) {
         const key = STORAGE_KEYS[hcSeason.storageKey];
         const currentBookings = getStorageItem<MasterBooking[]>(key, []);
         const updated = currentBookings.map(b => {
           if (b['Booking ID'] === selectedBooking['Booking ID']) {
             return { ...b, 'Contractor Number': workerId || undefined };
           }
           return b;
         });
         setStorageItem(key, updated);

         // Update route assignment as well if applicable
         const routeNumber = selectedBooking['Route Number'];
         if (routeNumber) {
           const ra = getStorageItem(STORAGE_KEYS.ROUTE_ASSIGNMENTS, {});
           if (workerId) ra[routeNumber] = workerId;
           else delete ra[routeNumber];
           setStorageItem(STORAGE_KEYS.ROUTE_ASSIGNMENTS, ra);
         }
      }
      setSelectedBooking(null);
    } catch (e) {
      console.error("Error assigning:", e);
      setError("Failed to assign contractor.");
    }
  };

  const bookingsByRoute = bookings.reduce((acc, booking) => {
    const route = booking['Route Number'] || 'Unassigned';
    if (!acc[route]) acc[route] = [];
    acc[route].push(booking);
    return acc;
  }, {} as Record<string, MasterBooking[]>);

  if (loading) return <div className="text-center text-cps-blue animate-pulse mt-8">Loading Jobs...</div>;
  if (error) return <div className="text-red-400 text-center mt-8">{error}</div>;

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
       {Object.entries(bookingsByRoute).sort(([a], [b]) => a.localeCompare(b)).map(([route, items]) => (
         <div key={route} className="space-y-1">
            <div className="flex items-baseline gap-2 mb-2 pt-2">
              <h3 className="text-sm font-medium text-cps-blue">{route}</h3>
              <span className="text-xs text-gray-400">({items.length})</span>
            </div>
            {items.map(booking => {
              const isCompleted = booking['Completed'] === 'x';
              const initials = getContractorInitials(booking);
              return (
                <div key={booking['Booking ID']} className={`rounded-lg p-2 flex items-center justify-between border ${isCompleted ? 'border-green-900/50 bg-green-900/10' : 'border-gray-700/50 bg-gray-800'}`}>
                   <div className="flex items-center gap-3 flex-1 min-w-0">
                      <button 
                        onClick={() => setSelectedBooking(booking)}
                        disabled={isCompleted}
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${isCompleted ? 'bg-green-700 text-white cursor-default' : (initials && initials !== '?') ? 'bg-cps-blue text-white hover:bg-blue-600' : 'bg-gray-700 text-gray-400 hover:bg-gray-600'}`}
                      >
                        {initials || '?'}
                      </button>
                      <span className="text-sm text-gray-300 truncate">{booking['Full Address']}</span>
                   </div>
                   <div className="flex items-center gap-2">
                      {booking['Prepaid'] === 'x' && <span className="text-[10px] bg-green-900/30 text-green-300 px-1.5 py-0.5 rounded">PP</span>}
                      <span className="text-sm font-medium text-gray-200">${parseFloat(booking['Price'] || '0').toFixed(0)}</span>
                   </div>
                </div>
              );
            })}
         </div>
       ))}
       
       {bookings.length === 0 && <div className="text-center text-gray-500 py-12">No prebooked jobs found.</div>}

       {selectedBooking && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 rounded-lg p-4 w-full max-w-sm">
             <div className="flex justify-between items-center mb-4">
               <h3 className="text-lg font-bold text-white">Assign Contractor</h3>
               <button onClick={() => setSelectedBooking(null)}><X className="text-gray-400" /></button>
             </div>
             <div className="mb-4 text-sm text-gray-400 border-b border-gray-700 pb-2">
               <p>{selectedBooking['Full Address']}</p>
               <p>Route: {selectedBooking['Route Number']}</p>
             </div>
             <div className="max-h-64 overflow-y-auto space-y-1">
                <button onClick={() => handleAssignContractor('')} className="w-full text-left px-4 py-2 text-red-300 hover:bg-gray-700 rounded">Unassign</button>
                {availableWorkers.map(w => (
                  <button 
                    key={w.contractorId}
                    onClick={() => handleAssignContractor(w.contractorId)}
                    className="w-full text-left px-4 py-2 text-gray-200 hover:bg-gray-700 rounded flex justify-between"
                  >
                    <span>{w.firstName} {w.lastName}</span>
                    <span className="text-xs bg-cps-blue text-white px-2 py-0.5 rounded">{w.firstName[0]}{w.lastName[0]}</span>
                  </button>
                ))}
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RMBookingsTab;