# Mettre de vraies photos et une vidéo de train

Le site affiche un dessin de train tant qu'aucune image n'est déposée. Dès que vous ajoutez des photos (ou une vidéo), elles remplacent le dessin dans l'en-tête de chaque page et sur la page de connexion.

## 3 étapes
1. Déposez vos fichiers dans le dossier **`frontend/img/hero/`**.
   - Photos : format horizontal, environ 1920 x 800 px, JPG de moins de 400 Ko chacune (4 photos conviennent).
   - Vidéo (facultatif) : un fichier `.mp4` de moins de 10 Mo, sans son ; elle remplace les photos.
2. Ouvrez **`frontend/js/medias.js`** et adaptez les noms de fichiers (`photos`, `video`). Les logos se déposent dans `frontend/img/` et se déclarent dans `logos`.
3. Rechargez le site avec **Ctrl + F5**. Les fichiers absents sont ignorés.

## D'où viennent les images (droits)
- **Recommandé** : la médiathèque ou le service communication de l'**ONCF** et de l'**IFF** (photos d'Al Boraq, de gares, d'ateliers, de formations). Vous travaillez pour ces organisations : demandez les fichiers officiels.
- **Images sous licence libre** (Wikimedia Commons, rubriques « Al Boraq », « Casa-Voyageurs », « Rabat-Ville »). **Vérifiez la licence de chaque fichier** sur sa page. La plupart exigent de citer l'auteur : indiquez-le dans le champ `credits` de `medias.js`, il s'affiche en pied de page.
- À éviter : copier les images du site de l'IFF ou d'un moteur de recherche sans autorisation.