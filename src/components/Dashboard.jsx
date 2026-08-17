import { useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabaseClients';
import { useNavigate } from 'react-router-dom';
import html2pdf from 'html2pdf.js';

export default function Dashboard() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState([]);
  const [dbClasses, setDbClasses] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Filtres
  const [filterCategory, setFilterCategory] = useState('');
  const [filterSeries, setFilterSeries] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSubclass, setFilterSubclass] = useState('');
  
  const navigate = useNavigate();
  const printListRef = useRef(null); // Référence pour la zone d'impression

  // États pour la fenêtre de gestion des classes
  const [showClassModal, setShowClassModal] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newCategory, setNewCategory] = useState('Primaire');
  const [newSeries, setNewSeries] = useState('');
  const [newMaxStudents, setNewMaxStudents] = useState(30);
  const [newNumSubs, setNewNumSubs] = useState(2);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
      if (!session) navigate('/admin/login');
    });
  }, [navigate]);

  const fetchStudents = async () => {
    const { data, error } = await supabase
      .from('students')
      .select('*, guardians(*)')
      .order('created_at', { ascending: false });
    if (error) console.error('Erreur:', error);
    else setStudents(data);
  };

  const fetchDbClasses = async () => {
    const { data, error } = await supabase.from('classes').select('*').order('name', { ascending: true });
    if (error) console.error('Erreur classes:', error);
    else if (data) setDbClasses(data);
  };

  useEffect(() => {
    if (session) {
      fetchStudents();
      fetchDbClasses();
    }
  }, [session]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/admin/login');
  };

  const handleAddClass = async () => {
    if (!newClassName) return alert("Veuillez entrer un nom de classe.");
    
    const finalName = newSeries ? `${newClassName} ${newSeries}` : newClassName;

    const { error } = await supabase.from('classes').insert([{
      name: finalName,
      category: newCategory,
      series: newCategory === '2nd Cycle' ? (newSeries || null) : null,
      max_per_subclass: newMaxStudents,
      num_subclasses: newNumSubs
    }]);

    if (error) {
      alert("Erreur: " + error.message);
    } else {
      setNewClassName('');
      setNewSeries('');
      fetchDbClasses();
      alert("Classe ajoutée avec succès !");
    }
  };

  const handleDeleteClass = async (classId, className) => {
    if (window.confirm(`⚠️ Supprimer la classe ${className} ?`)) {
      const { error } = await supabase.from('classes').delete().eq('id', classId);
      if (error) alert("Erreur lors de la suppression.");
      else fetchDbClasses();
    }
  };

  // Statistiques
  const totalStudents = students.length;
  const statsByClass = dbClasses
    .filter(c => !filterCategory || c.category === filterCategory)
    .filter(c => !filterSeries || c.series === filterSeries)
    .map(cls => {
      return { id: cls.id, name: cls.name, count: students.filter(s => s.requested_class === cls.name).length };
    });

  const filteredStudents = students.filter(student => {
    const fullName = `${student.first_name} ${student.last_name}`.toLowerCase();
    const matchesSearch = fullName.includes(searchTerm.toLowerCase()) || 
           (student.matricule?.toLowerCase().includes(searchTerm.toLowerCase())) ||
           (student.dossier_number?.toLowerCase().includes(searchTerm.toLowerCase()));
           
    const studentClassInfo = dbClasses.find(c => c.name === student.requested_class);
    const matchesCategory = !filterCategory || (studentClassInfo?.category === filterCategory);
    const matchesSeries = !filterSeries || (studentClassInfo?.series === filterSeries);
    
    const matchesClass = !filterClass || student.requested_class === filterClass;
    const matchesSubclass = !filterSubclass || student.subclass === filterSubclass;
    
    return matchesSearch && matchesCategory && matchesSeries && matchesClass && matchesSubclass;
  });

  const dropdownClasses = dbClasses.filter(c => 
    (!filterCategory || c.category === filterCategory) && 
    (!filterSeries || c.series === filterSeries)
  );

  const getWhatsAppNumber = (student) => {
    if (!student.guardians || student.guardians.length === 0) return null;
    const pere = student.guardians.find(g => g.type === 'pere');
    const mere = student.guardians.find(g => g.type === 'mere');
    const tuteur = student.guardians.find(g => g.type === 'tuteur');
    const parent = pere || mere || tuteur;
    if (!parent || !parent.whatsapp_number) return null;
    return parent.whatsapp_number.replace(/\s+/g, '');
  };

    // Fonction pour imprimer la liste PDF
  const handlePrintList = () => {
    if (filteredStudents.length === 0) return alert("Aucun élève à imprimer dans ce filtre.");
    
    // On génère le HTML directement en texte (plus fiable pour html2pdf)
    const rowsHtml = sortedForPrint.map((s, index) => `
      <tr>
        <td style="padding: 8px; border: 1px solid #ddd;">${index + 1}</td>
        <td style="padding: 8px; border: 1px solid #ddd; font-weight: bold;">${s.last_name} ${s.first_name}</td>
        <td style="padding: 8px; border: 1px solid #ddd;">${s.matricule || 'N/A'}</td>
        <td style="padding: 8px; border: 1px solid #ddd;">${getWhatsAppNumber(s) || 'N/A'}</td>
      </tr>
    `).join('');

    const htmlContent = `
      <div style="padding: 20px; width: 800px; background-color: white; font-family: sans-serif;">
        <div style="text-align: center; margin-bottom: 20px; border-bottom: 2px solid #333; padding-bottom: 10px;">
          <h1 style="font-size: 24px; margin: 0; text-transform: uppercase;">EcoleKonnect</h1>
          <h2 style="font-size: 18px; margin: 5px 0;">
            Liste des élèves : ${filterClass || 'Toutes les classes'} ${filterSubclass || ''}
          </h2>
          <p style="font-size: 12px; color: #666;">Année Scolaire 2024-2025 - Date d'édition : ${new Date().toLocaleDateString('fr-FR')}</p>
        </div>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <thead>
            <tr style="background-color: #f3f4f6;">
              <th style="padding: 8px; border: 1px solid #ddd; text-align: left;">N°</th>
              <th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Nom et Prénoms</th>
              <th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Matricule</th>
              <th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Contact Parent</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    `;

    html2pdf().set({
      margin: 10,
      filename: `Liste_${filterClass || 'Toutes_Classes'}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    }).from(htmlContent).save();
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center text-gray-500">Chargement...</div>;
  if (!session) return null;

  const CategoryPills = () => (
    <div className="flex gap-2 flex-wrap mb-3">
      {['', 'Primaire', '1er Cycle', '2nd Cycle'].map(cat => (
        <button 
          key={cat} 
          onClick={() => { setFilterCategory(cat); setFilterSeries(''); setFilterClass(''); }} 
          className={`px-3 py-1 text-xs rounded-full font-medium transition ${filterCategory === cat ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
        >
          {cat === '' ? 'Tous' : cat}
        </button>
      ))}
    </div>
  );

  const SeriesPills = () => {
    if (filterCategory !== '2nd Cycle') return null;
    return (
      <div className="flex gap-2 flex-wrap mb-3">
        <button 
          onClick={() => setFilterSeries('')} 
          className={`px-3 py-1 text-xs rounded-full font-medium transition ${filterSeries === '' ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
        >
          Toutes Séries
        </button>
        {['A', 'C', 'D'].map(s => (
          <button 
            key={s} 
            onClick={() => setFilterSeries(s)} 
            className={`px-3 py-1 text-xs rounded-full font-medium transition ${filterSeries === s ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            Série {s}
          </button>
        ))}
      </div>
    );
  };

  // Liste triée par ordre alphabétique pour l'impression
  const sortedForPrint = [...filteredStudents].sort((a, b) => a.last_name.localeCompare(b.last_name));

  return (
    <div className="min-h-screen bg-gray-100">
            <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold">EK</div>
            <h1 className="text-xl font-bold text-gray-800">Tableau de bord Admin</h1>
          </div>
          <div className="flex items-center gap-4">
            <button 
              onClick={() => navigate('/')} 
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium text-sm hidden sm:flex items-center gap-2"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M8 4a.5.5 0 0 1 .5.5V6H10a.5.5 0 0 1 0 1H8.5v1.5a.5.5 0 0 1-1 0V7H6a.5.5 0 0 1 0-1h1.5V4.5A.5.5 0 0 1 8 4z"/><path d="M14 7.5a5.5 5.5 0 0 1-4.5 5.414V9.75a.75.75 0 0 0-1.5 0v3.164A5.5 5.5 0 1 1 14 7.5z"/><path d="M8 0a8 8 0 1 0 0 16A8 8 0 0 0 8 0zM1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0z"/></svg>
              Inscription Rapide
            </button>
            <button onClick={handleLogout} className="px-4 py-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 font-medium text-sm">Déconnexion</button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        
        {/* Statistiques */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mb-8">
          <div className="flex justify-between items-center mb-4">
            <div>
              <p className="text-sm font-medium text-gray-500">Total Inscrits</p>
              <p className="text-3xl font-bold text-blue-600">{totalStudents}</p>
            </div>
            <button onClick={() => setShowClassModal(true)} className="text-xs bg-blue-50 text-blue-600 px-3 py-1 rounded-lg font-medium hover:bg-blue-100">
              ⚙️ Gérer les classes
            </button>
          </div>

          <div className="border-t pt-4">
            <p className="text-sm font-medium text-gray-500 mb-2">Effectifs par classe</p>
            <CategoryPills />
            <SeriesPills />
            
            <div className="max-h-28 overflow-y-auto pr-2 mt-2">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {statsByClass.map((stat) => (
                  <div key={stat.id} className="flex justify-between items-center bg-gray-50 px-3 py-1 rounded-lg text-sm">
                    <span className="text-gray-600 truncate">{stat.name}</span>
                    <span className="font-bold text-gray-900 ml-2">{stat.count}</span>
                  </div>
                ))}
                {statsByClass.length === 0 && <p className="text-gray-400 text-sm">Aucune classe dans cette catégorie</p>}
              </div>
            </div>
          </div>
        </div>

        {/* Recherche et Filtres */}
        <div className="bg-white p-4 rounded-xl shadow-sm mb-6 flex flex-col md:flex-row gap-4 items-center">
          <div className="flex-1 relative w-full">
            <input
              type="text"
              placeholder="Rechercher (Nom, Matricule, Dossier)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
            <svg className="w-5 h-5 text-gray-400 absolute left-3 top-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
          </div>
          
          <select 
            value={filterClass} 
            onChange={(e) => setFilterClass(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white w-full md:w-auto"
          >
            <option value="">Toutes les classes</option>
            {dropdownClasses.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>

          <select 
            value={filterSubclass} 
            onChange={(e) => setFilterSubclass(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white w-full md:w-auto"
          >
            <option value="">Sous-classes</option>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
            <option value="D">D</option>
          </select>

          {/* Bouton Imprimer */}
          <button onClick={handlePrintList} className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium text-sm whitespace-nowrap w-full md:w-auto">
            🖨️ Imprimer la liste
          </button>
        </div>

        {/* Tableau */}
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Élève & Contact</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Classe</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase hidden md:table-cell">Matricule</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase hidden md:table-cell">N° Dossier</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Statut</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {filteredStudents.length === 0 ? (
                  <tr><td colSpan="5" className="px-6 py-12 text-center text-gray-400">Aucun élève trouvé...</td></tr>
                ) : (
                  filteredStudents.map((student) => {
                    const waNumber = getWhatsAppNumber(student);
                    return (
                      <tr key={student.id} className="hover:bg-gray-50 transition">
                        
                        <td className="px-6 py-4 whitespace-nowrap cursor-pointer" onClick={() => navigate(`/admin/student/${student.id}`)}>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center">
                              <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-bold text-sm mr-3">
                                {student.first_name?.charAt(0)}{student.last_name?.charAt(0)}
                              </div>
                              <div>
                                <div className="font-medium text-gray-800">{student.first_name} {student.last_name}</div>
                                <div className="text-sm text-gray-500">{student.neighborhood}</div>
                              </div>
                            </div>
                            
                            {waNumber ? (
                              <a 
                                href={`https://wa.me/${waNumber}`} 
                                target="_blank" 
                                rel="noreferrer" 
                                title="Contacter le parent sur WhatsApp"
                                onClick={(e) => e.stopPropagation()}
                                className="text-green-600 hover:bg-green-50 p-2 rounded-full inline-flex items-center justify-center ml-2"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413z"/></svg>
                              </a>
                            ) : (
                              <span className="text-gray-300 text-xs italic ml-2">Pas de contact</span>
                            )}
                          </div>
                        </td>

                        <td className="px-6 py-4 whitespace-nowrap cursor-pointer" onClick={() => navigate(`/admin/student/${student.id}`)}>
                          <span className="px-3 py-1 inline-flex text-xs font-semibold rounded-full bg-indigo-100 text-indigo-800">
                            {student.requested_class ? `${student.requested_class} ${student.subclass || ''}` : (student.subclass || 'N/A')}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 hidden md:table-cell cursor-pointer" onClick={() => navigate(`/admin/student/${student.id}`)}>
                          {student.matricule || <span className="text-gray-400 italic">Non attribué</span>}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 hidden md:table-cell cursor-pointer" onClick={() => navigate(`/admin/student/${student.id}`)}>
                          <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs font-medium">{student.dossier_number}</span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap cursor-pointer" onClick={() => navigate(`/admin/student/${student.id}`)}>
                          <span className={`px-3 py-1 inline-flex text-xs font-semibold rounded-full ${
                            student.payment_status === 'Payé' ? 'bg-green-100 text-green-800' : 
                            student.payment_status === 'Accompte' ? 'bg-blue-100 text-blue-800' : 
                            'bg-yellow-100 text-yellow-800'
                          }`}>
                            {student.payment_status || 'En attente'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* FENÊTRE MODALE DE GESTION DES CLASSES */}
      {showClassModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-gray-800">Gestion des classes</h2>
              <button onClick={() => setShowClassModal(false)} className="text-gray-400 hover:text-gray-600 text-2xl">&times;</button>
            </div>

            <div className="space-y-3 mb-6 bg-gray-50 p-4 rounded-lg">
              <h3 className="font-semibold text-gray-700 text-sm">Ajouter une nouvelle classe</h3>
              
              <div>
                <label className="text-xs text-gray-500 mb-1 block">Catégorie (Cycle)</label>
                <select 
                  value={newCategory} 
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-md text-sm outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="Primaire">Primaire</option>
                  <option value="1er Cycle">1er Cycle</option>
                  <option value="2nd Cycle">2nd Cycle</option>
                </select>
              </div>

              <input 
                type="text" 
                placeholder="Nom (ex: CM1, Terminale)" 
                value={newClassName} 
                onChange={(e) => setNewClassName(e.target.value)}
                className="w-full p-2 border border-gray-300 rounded-md text-sm outline-none focus:ring-2 focus:ring-blue-500"
              />

              {newCategory === '2nd Cycle' && (
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Série (Optionnelle)</label>
                  <input 
                    type="text" 
                    placeholder="Ex: A, C, D..." 
                    value={newSeries} 
                    onChange={(e) => setNewSeries(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded-md text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-500">Max / groupe</label>
                  <input 
                    type="number" 
                    value={newMaxStudents} 
                    onChange={(e) => setNewMaxStudents(parseInt(e.target.value))}
                    className="w-full p-2 border border-gray-300 rounded-md text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500">Nb de groupes</label>
                  <input 
                    type="number" 
                    value={newNumSubs} 
                    onChange={(e) => setNewNumSubs(parseInt(e.target.value))}
                    className="w-full p-2 border border-gray-300 rounded-md text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              <button onClick={handleAddClass} className="w-full bg-blue-600 text-white py-2 rounded-md hover:bg-blue-700 text-sm font-medium mt-2">
                ➕ Ajouter la classe
              </button>
            </div>

            <div className="space-y-4">
              {['Primaire', '1er Cycle', '2nd Cycle'].map(cat => {
                const classesInCat = dbClasses.filter(c => c.category === cat);
                if (classesInCat.length === 0) return null;
                
                return (
                  <div key={cat}>
                    <h4 className="text-xs font-bold text-gray-500 uppercase mb-2 border-b pb-1">{cat}</h4>
                    <div className="space-y-2">
                      {classesInCat.map((cls) => (
                        <div key={cls.id} className="flex justify-between items-center bg-white border border-gray-100 p-3 rounded-lg shadow-sm">
                          <div>
                            <p className="font-medium text-gray-800">{cls.name}</p>
                            <p className="text-xs text-gray-500">
                              {cls.num_subclasses} sous-classes • {cls.max_per_subclass} élèves/groupe
                            </p>
                          </div>
                          <button 
                            onClick={() => handleDeleteClass(cls.id, cls.name)}
                            className="text-red-500 hover:bg-red-50 p-2 rounded-lg text-sm"
                          >
                            🗑️
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
              
              {dbClasses.length === 0 && <p className="text-center text-gray-400 text-sm py-4">Aucune classe configurée.</p>}
            </div>
          </div>
        </div>
      )}

      {/* ZONE D'IMPRESSION INVISIBLE (utilisée pour générer le PDF) */}
      <div ref={printListRef} style={{ position: 'absolute', left: '-9999px', top: 0, width: '800px', backgroundColor: 'white', padding: '20px' }}>
        <div style={{ textAlign: 'center', marginBottom: '20px', borderBottom: '2px solid #333', paddingBottom: '10px' }}>
          <h1 style={{ fontSize: '24px', margin: 0, textTransform: 'uppercase' }}>EcoleKonnect</h1>
          <h2 style={{ fontSize: '18px', margin: '5px 0' }}>
            Liste des élèves : {filterClass || 'Toutes les classes'} {filterSubclass || ''}
          </h2>
          <p style={{ fontSize: '12px', color: '#666' }}>Année Scolaire 2024-2025 - Date d'édition : {new Date().toLocaleDateString('fr-FR')}</p>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
          <thead>
            <tr style={{ backgroundColor: '#f3f4f6' }}>
              <th style={{ padding: '8px', border: '1px solid #ddd', textAlign: 'left' }}>N°</th>
              <th style={{ padding: '8px', border: '1px solid #ddd', textAlign: 'left' }}>Nom et Prénoms</th>
              <th style={{ padding: '8px', border: '1px solid #ddd', textAlign: 'left' }}>Matricule</th>
              <th style={{ padding: '8px', border: '1px solid #ddd', textAlign: 'left' }}>Contact Parent</th>
            </tr>
          </thead>
          <tbody>
            {sortedForPrint.map((s, index) => (
              <tr key={s.id}>
                <td style={{ padding: '8px', border: '1px solid #ddd' }}>{index + 1}</td>
                <td style={{ padding: '8px', border: '1px solid #ddd', fontWeight: 'bold' }}>{s.last_name} {s.first_name}</td>
                <td style={{ padding: '8px', border: '1px solid #ddd' }}>{s.matricule || 'N/A'}</td>
                <td style={{ padding: '8px', border: '1px solid #ddd' }}>{getWhatsAppNumber(s) || 'N/A'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

    </div>
  );
}