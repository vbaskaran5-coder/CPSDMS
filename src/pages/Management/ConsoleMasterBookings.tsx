// src/pages/Management/ConsoleMasterBookings.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import {
  Search,
  Loader,
  CheckCircle2,
  XCircle,
  DollarSign,
  Phone,
  ChevronDown,
  ChevronUp,
  Edit,
  Ban,
  Plus,
} from 'lucide-react';
import {
  getStorageItem,
  setStorageItem,
  STORAGE_KEYS,
  getSeasonConfigById,
} from '../../lib/localStorage';
import { MasterBooking, ConsoleProfile } from '../../types';
import * as bookingHelpers from '../../lib/bookingStoreHelpers';
import EditBookingModal from '../../components/EditBookingModal';
import AddBookingModal from '../../components/AddBookingModal'; // New Import
import { ensureEastTerritoryStructureFetched } from '../../lib/dataSyncService';

const ConsoleMasterBookings: React.FC = () => {
  const { consoleProfileId } = useParams<{ consoleProfileId: string }>();
  const [bookings, setBookings] = useState<MasterBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('active');
  const [activeSeasonName, setActiveSeasonName] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  
  // --- Territory Data for Add Modal ---
  const [availableRoutes, setAvailableRoutes] = useState<string[]>([]);

  // --- Modal States ---
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedBookingForEdit, setSelectedBookingForEdit] = useState<MasterBooking | null>(null);
  
  // Completion State
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>('Billed');

  useEffect(() => {
    loadData();
    const handleStorageUpdate = (e: any) => {
      if (e.detail?.key?.startsWith('bookings_')) {
        loadData();
      }
    };
    window.addEventListener('storageUpdated', handleStorageUpdate);
    return () => window.removeEventListener('storageUpdated', handleStorageUpdate);
  }, [consoleProfileId]);

  const loadData = async () => {
    try {
      setLoading(true);
      const profileId = parseInt(consoleProfileId || '0', 10);
      if (!profileId) return;

      const profiles = getStorageItem<ConsoleProfile[]>(
        STORAGE_KEYS.CONSOLE_PROFILES,
        []
      );
      const profile = profiles.find((p) => p.id === profileId);
      if (!profile || !profile.activeSeasonHardcodedId) {
        setLoading(false);
        return;
      }

      const hcSeason = getSeasonConfigById(profile.activeSeasonHardcodedId);
      setActiveSeasonName(hcSeason ? hcSeason.name : '');

      const loadedBookings = bookingHelpers.getBookingsForConsoleSeason(
        profileId,
        profile.activeSeasonHardcodedId
      );
      
      loadedBookings.sort((a, b) => {
        if (a.Completed !== 'x' && b.Completed === 'x') return -1;
        if (a.Completed === 'x' && b.Completed !== 'x') return 1;
        return (a['Route Number'] || '').localeCompare(b['Route Number'] || '');
      });

      setBookings(loadedBookings);

      // --- Load Routes for Add Modal ---
      const structure = await ensureEastTerritoryStructureFetched();
      const assignments = getStorageItem(STORAGE_KEYS.TERRITORY_ASSIGNMENTS, {});
      
      // Find all maps assigned to this profile ID
      const assignedMaps = Object.keys(assignments).filter(mapName => {
        const assignedIds = assignments[mapName];
        return Array.isArray(assignedIds) && assignedIds.includes(profileId);
      });

      const routesSet = new Set<string>();
      
      // Extract routes from assigned maps using structure
      assignedMaps.forEach(mapName => {
        // Find which group this map belongs to
        const groupName = Object.keys(structure).find(g => structure[g][mapName]);
        if (groupName) {
          const routes = structure[groupName][mapName] || [];
          routes.forEach(r => routesSet.add(r));
        }
      });

      setAvailableRoutes(Array.from(routesSet).sort());

    } catch (error) {
      console.error('Error loading master bookings:', error);
    } finally {
      setLoading(false);
    }
  };

  // --- Handlers ---

  const toggleExpand = (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
      setCompletingId(null);
    } else {
      setExpandedId(id);
      setCompletingId(null);
    }
  };

  const handleEditClick = (e: React.MouseEvent, booking: MasterBooking) => {
    e.stopPropagation();
    setSelectedBookingForEdit(booking);
    setIsEditModalOpen(true);
  };

  const handleCancelJob = (e: React.MouseEvent, booking: MasterBooking) => {
    e.stopPropagation();
    if (window.confirm('Are you sure you want to cancel this job?')) {
       updateBooking(booking['Booking ID'], { Status: 'cancelled', Completed: '' });
    }
  };

  const initiateCompletion = (e: React.MouseEvent, booking: MasterBooking) => {
    e.stopPropagation();
    setCompletingId(booking['Booking ID']);
    if (booking.Prepaid === 'x') setSelectedPaymentMethod('Prepaid');
    else setSelectedPaymentMethod('Billed');
  };

  const confirmCompletion = (booking: MasterBooking) => {
    updateBooking(booking['Booking ID'], {
      Completed: 'x',
      Status: '',
      'Payment Method': selectedPaymentMethod,
      'Date Completed': new Date().toISOString().split('T')[0]
    });
    setCompletingId(null);
    setExpandedId(null);
  };

  const updateBooking = (bookingId: string, updates: Partial<MasterBooking>) => {
    try {
      const profileId = parseInt(consoleProfileId || '0', 10);
      const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
      const profile = profiles.find(p => p.id === profileId);
      if (!profile?.activeSeasonHardcodedId) return;

      const hcSeason = getSeasonConfigById(profile.activeSeasonHardcodedId);
      if (!hcSeason?.storageKey) return;

      const storageKey = STORAGE_KEYS[hcSeason.storageKey];
      const currentBookings = getStorageItem<MasterBooking[]>(storageKey, []);
      
      const updatedList = currentBookings.map(b => 
        b['Booking ID'] === bookingId ? { ...b, ...updates } : b
      );

      setStorageItem(storageKey, updatedList);
      loadData();
    } catch (err) {
      console.error("Failed to update booking", err);
    }
  };

  const handleSaveEdit = (bookingId: string, updates: Partial<MasterBooking>) => {
    updateBooking(bookingId, updates);
    setIsEditModalOpen(false);
    setSelectedBookingForEdit(null);
  };

  const handleSaveNewBooking = (newBookingData: Partial<MasterBooking>) => {
    try {
      const profileId = parseInt(consoleProfileId || '0', 10);
      const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
      const profile = profiles.find(p => p.id === profileId);
      if (!profile?.activeSeasonHardcodedId) return;

      const hcSeason = getSeasonConfigById(profile.activeSeasonHardcodedId);
      if (!hcSeason?.storageKey) return;

      const storageKey = STORAGE_KEYS[hcSeason.storageKey];
      const currentBookings = getStorageItem<MasterBooking[]>(storageKey, []);

      // Generate ID
      const newId = `${newBookingData['Route Number']}-MANUAL-${Date.now()}`;
      const fullBooking = { ...newBookingData, 'Booking ID': newId } as MasterBooking;

      setStorageItem(storageKey, [...currentBookings, fullBooking]);
      loadData();
      setIsAddModalOpen(false);
    } catch (err) {
      console.error("Error adding booking:", err);
    }
  };

  // --- Helpers ---
  const getFeatureBadges = (booking: MasterBooking) => {
    const badges = [];
    if (booking['Call First']?.toLowerCase() === 'x') badges.push('CF');
    if (booking['Must be home']?.toLowerCase() === 'x') badges.push('MBH');
    if (booking['Gate']?.toLowerCase() === 'x') badges.push('GATE');
    if (booking['Sprinkler']?.toLowerCase() === 'x') badges.push('SS');
    if (booking['Second Run']?.toLowerCase() === 'x') badges.push('2ND');
    return badges;
  };

  // --- Stats & Tabs ---
  const counts = useMemo(() => {
    return {
      active: bookings.filter(b => b.Completed !== 'x' && b.Status !== 'cancelled').length,
      completed: bookings.filter(b => b.Completed === 'x').length,
      cancelled: bookings.filter(b => b.Status === 'cancelled').length,
    };
  }, [bookings]);

  // --- Filtering ---
  const filteredBookings = useMemo(() => {
    return bookings.filter((booking) => {
      const searchLower = searchTerm.toLowerCase();
      const matchesSearch =
        (booking['Full Address'] || '').toLowerCase().includes(searchLower) ||
        (booking['First Name'] || '').toLowerCase().includes(searchLower) ||
        (booking['Last Name'] || '').toLowerCase().includes(searchLower) ||
        (booking['Route Number'] || '').toLowerCase().includes(searchLower);

      if (!matchesSearch) return false;

      if (statusFilter === 'active') return booking.Completed !== 'x' && booking.Status !== 'cancelled';
      if (statusFilter === 'completed') return booking.Completed === 'x';
      if (statusFilter === 'cancelled') return booking.Status === 'cancelled';

      return true;
    });
  }, [bookings, searchTerm, statusFilter]);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader className="w-8 h-8 text-cps-blue animate-spin" />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-gray-900">
      {/* --- Fixed Header --- */}
      <div className="flex-none p-4 border-b border-gray-800 bg-gray-900 z-10 shadow-sm">
        <div className="flex justify-between items-start mb-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Master Bookings</h1>
            <p className="text-sm text-gray-400">
              {activeSeasonName}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-grow">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Search by name, address, or route..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-gray-400 focus:outline-none focus:border-cps-blue focus:ring-1 focus:ring-cps-blue transition-colors"
            />
          </div>
          
          <div className="flex overflow-x-auto pb-1 sm:pb-0 gap-2 no-scrollbar">
            {(['active', 'completed', 'cancelled'] as const).map((filter) => (
              <button
                key={filter}
                onClick={() => setStatusFilter(filter)}
                className={`px-3 py-2 rounded-lg text-xs font-medium capitalize whitespace-nowrap transition-colors border ${
                  statusFilter === filter
                    ? 'bg-cps-blue text-white border-cps-blue'
                    : 'bg-gray-800 text-gray-400 border-gray-700 hover:bg-gray-700'
                }`}
              >
                {filter} ({counts[filter]})
              </button>
            ))}

            {/* Manual Add Button */}
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-3 py-2 rounded-lg text-xs font-medium capitalize whitespace-nowrap transition-colors border bg-gray-800 text-gray-400 border-gray-700 hover:bg-gray-700 flex items-center gap-1"
            >
              <Plus size={14} /> Manual Add
            </button>
          </div>
        </div>
      </div>

      {/* --- Scrollable List Area --- */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2 scrollbar-thin scrollbar-thumb-gray-700 scrollbar-track-gray-900">
        {filteredBookings.length > 0 ? (
          filteredBookings.map((booking) => {
            const badges = getFeatureBadges(booking);
            const isExpanded = expandedId === booking['Booking ID'];
            const isCompleted = booking.Completed === 'x';

            return (
              <div
                key={booking['Booking ID']}
                className={`bg-gray-800 border rounded-lg transition-all overflow-hidden ${isExpanded ? 'border-cps-blue ring-1 ring-cps-blue' : 'border-gray-700 hover:border-gray-600'}`}
              >
                {/* Main Row (Click to Toggle) */}
                <div 
                  onClick={() => toggleExpand(booking['Booking ID'])}
                  className="p-3 flex items-center justify-between gap-4 cursor-pointer"
                >
                  {/* Left Side: Route, PropertyType, Address, Name, Phone */}
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {/* Route Badge */}
                    <span className={`flex-shrink-0 text-xs font-mono px-1.5 py-0.5 rounded border ${booking['Route Number'] ? 'text-cps-blue bg-blue-900/20 border-blue-900/30' : 'text-gray-500 bg-gray-700/30 border-gray-700/50'}`}>
                      {booking['Route Number'] || '--'}
                    </span>

                    {/* FP/FO/BO Badge */}
                    {booking['FO/BO/FP'] && (
                       <span className="flex-shrink-0 text-xs font-bold text-gray-300 bg-gray-700 px-1.5 py-0.5 rounded border border-gray-600">
                         {booking['FO/BO/FP']}
                       </span>
                    )}

                    {/* Info Block */}
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm min-w-0">
                       <span className="font-medium text-white truncate" title={booking['Full Address']}>
                          {booking['Full Address']}
                       </span>
                       <span className="text-gray-400 truncate flex items-center gap-1">
                          {booking['First Name']} {booking['Last Name']}
                       </span>
                       <span className="text-gray-500 flex items-center gap-1 text-xs">
                          <Phone size={10} />
                          {booking['Cell Phone'] || booking['Home Phone'] || '--'}
                       </span>
                    </div>
                  </div>

                  {/* Right Side: Badges & Price */}
                  <div className="flex items-center gap-3 flex-shrink-0">
                     {/* Feature Badges */}
                     <div className="flex items-center gap-1">
                       {badges.map(badge => (
                         <span key={badge} className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-900/40 text-purple-300 border border-purple-900/50">
                           {badge}
                         </span>
                       ))}
                     </div>

                     <div className="text-sm font-medium text-gray-300">
                        ${parseFloat(booking.Price || '0').toFixed(2)}
                     </div>

                     {/* Only Show Cancelled or Prepaid badges (No Pending) */}
                     <div className="flex items-center gap-2">
                        {booking.Status === 'cancelled' && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-red-900/30 text-red-300 border border-red-900/50">
                            Cancelled
                          </span>
                        )}
                        {booking.Completed === 'x' && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-green-900/30 text-green-300 border border-green-900/50">
                            Completed
                          </span>
                        )}
                        
                        {/* Explicit Statuses like Redo */}
                        {!booking.Completed && booking.Status && booking.Status !== 'cancelled' && (
                           <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-yellow-900/30 text-yellow-300 border border-yellow-900/50">
                            {booking.Status}
                          </span>
                        )}

                        {booking.Prepaid === 'x' && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-green-900/30 text-green-300 border border-green-900/50">
                            Prepaid
                          </span>
                        )}
                     </div>
                     
                     {isExpanded ? <ChevronUp size={16} className="text-gray-500" /> : <ChevronDown size={16} className="text-gray-500" />}
                  </div>
                </div>

                {/* Expanded Action Area */}
                {isExpanded && (
                  <div className="px-3 pb-3 pt-1 bg-gray-900/50 border-t border-gray-800 flex flex-col sm:flex-row justify-between items-center gap-3 animate-fade-in">
                    <div className="text-xs text-gray-400 italic">
                      {booking['Log Sheet Notes'] ? `Notes: ${booking['Log Sheet Notes']}` : 'No notes available'}
                    </div>
                    
                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                      {/* Edit Button */}
                      <button 
                        onClick={(e) => handleEditClick(e, booking)}
                        className="flex items-center gap-1 px-3 py-1.5 bg-gray-700 text-gray-200 rounded hover:bg-gray-600 text-xs transition-colors"
                      >
                        <Edit size={14} /> Edit
                      </button>

                      {!isCompleted && booking.Status !== 'cancelled' && (
                        <>
                          {/* Cancel Button */}
                          <button 
                            onClick={(e) => handleCancelJob(e, booking)}
                            className="flex items-center gap-1 px-3 py-1.5 bg-red-900/20 text-red-300 border border-red-900/50 rounded hover:bg-red-900/40 text-xs transition-colors"
                          >
                            <Ban size={14} /> Cancel
                          </button>

                          {/* Complete Flow */}
                          {completingId === booking['Booking ID'] ? (
                             <div className="flex items-center gap-2 bg-gray-800 p-1 rounded border border-gray-600" onClick={e => e.stopPropagation()}>
                                <select 
                                  value={selectedPaymentMethod} 
                                  onChange={(e) => setSelectedPaymentMethod(e.target.value)}
                                  className="bg-gray-700 text-white text-xs rounded border-none py-1 pl-2 pr-6 focus:ring-0"
                                >
                                  <option value="Billed">Billed</option>
                                  <option value="Cash">Cash</option>
                                  <option value="Cheque">Cheque</option>
                                  <option value="Credit">Credit Card</option>
                                  <option value="E-Transfer">E-Transfer</option>
                                  <option value="Prepaid">Prepaid</option>
                                </select>
                                <button 
                                  onClick={() => confirmCompletion(booking)}
                                  className="p-1 bg-green-600 text-white rounded hover:bg-green-500"
                                >
                                  <CheckCircle2 size={14} />
                                </button>
                                <button 
                                  onClick={() => setCompletingId(null)}
                                  className="p-1 bg-gray-600 text-gray-300 rounded hover:bg-gray-500"
                                >
                                  <XCircle size={14} />
                                </button>
                             </div>
                          ) : (
                            <button 
                              onClick={(e) => initiateCompletion(e, booking)}
                              className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white rounded hover:bg-green-500 text-xs transition-colors"
                            >
                              <CheckCircle2 size={14} /> Complete
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="flex flex-col items-center justify-center h-64 text-gray-500">
             <Search className="w-12 h-12 mb-2 opacity-20" />
             <p>No bookings found matching your criteria.</p>
          </div>
        )}
      </div>

      {/* Edit Modal */}
      {isEditModalOpen && selectedBookingForEdit && (
        <EditBookingModal 
          booking={selectedBookingForEdit}
          onSave={handleSaveEdit}
          onClose={() => setIsEditModalOpen(false)}
        />
      )}

      {/* Add Modal */}
      {isAddModalOpen && (
        <AddBookingModal 
          availableRoutes={availableRoutes}
          onSave={handleSaveNewBooking}
          onClose={() => setIsAddModalOpen(false)}
        />
      )}
    </div>
  );
};

export default ConsoleMasterBookings;