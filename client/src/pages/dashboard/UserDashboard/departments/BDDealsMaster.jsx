import React, { useState, useContext, useEffect } from 'react';
import apiClient from '../../../../services/apiClient';
import ClientOpportunitiesWorkspace from '../users/Clients/ClientOpportunitiesWorkspace';
import { AppContext } from '../../../../context/AppContext';

export default function BDDealsMaster({ isEmbedded = false, initialOpenAI = false }) {
  const { user } = useContext(AppContext) || {};
  const [clients, setClients] = useState([]);
  const [employees, setEmployees] = useState([]);

  useEffect(() => {
    Promise.all([
      apiClient.get('/bd/clients', { params: { limit: 200 } }),
      apiClient.get('/users', { params: { limit: 200 } }).catch(() => ({ data: { data: [] } })),
    ])
      .then(([cRes, eRes]) => {
        if (cRes.data?.success) {
          setClients(Array.isArray(cRes.data.data) ? cRes.data.data : cRes.data.data?.clients || []);
        }
        if (eRes.data?.success) {
          setEmployees(Array.isArray(eRes.data.data) ? eRes.data.data : []);
        }
      })
      .catch((err) => {
        console.warn('Metadata fetch warning:', err);
      });
  }, []);

  return (
    <ClientOpportunitiesWorkspace
      clients={clients}
      employees={employees}
      user={user}
      isEmbedded={isEmbedded}
      initialOpenAI={initialOpenAI}
    />
  );
}
