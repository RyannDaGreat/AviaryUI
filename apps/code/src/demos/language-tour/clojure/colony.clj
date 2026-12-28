;; Penguin colony census: total, largest colony, and a status label per colony.
(ns colony)

(def colonies
  [{:name "Ross Point"  :birds 1240}
   {:name "Cape Ardent" :birds 860}
   {:name "Shelf Rock"  :birds 2310}
   {:name "Little Floe" :birds 95}])

(defn status [{:keys [birds]}]
  (cond
    (>= birds 1000) "thriving"
    (>= birds 200)  "stable"
    :else           "fragile"))

(let [total   (reduce + (map :birds colonies))
      largest (apply max-key :birds colonies)]
  (doseq [{:keys [name birds] :as colony} colonies]
    (println (format "%-12s %5d  %s" name birds (status colony))))
  (println "Total:" total)
  (println (str "Largest: " (:name largest) " (" (:birds largest) ")")))
